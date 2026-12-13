import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode } from 'react'
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/errors.ts'
import type { Session } from '../api/types.ts'
import { renderWithQueries } from '../test/renderWithQueries.tsx'
import { SessionBar } from './SessionBar.tsx'
import { type SignInApi, SignInPage } from './SignInPage.tsx'

const ada: Session = {
  user: { id: 'u-1', email: 'ada@example.com', roles: ['operator'] },
  csrfToken: 'csrf-1',
}

const apiError = (status: number, code: string) => new ApiError(status, [{ status, code, title: 'Error' }])

function fakeApi(overrides: Partial<SignInApi> = {}): SignInApi {
  return {
    getCurrentUser: () => Promise.reject(apiError(401, 'unauthenticated')),
    requestSignInLink: () => Promise.resolve(),
    signIn: () => Promise.resolve(ada),
    signOut: () => Promise.resolve(),
    ...overrides,
  }
}

function Where() {
  const location = useLocation()
  return <p data-testid="where">{location.pathname + location.hash}</p>
}

// Goes to an address as the address bar does, without remounting the page.
let goTo: (path: string) => void = () => {}

function AddressBar() {
  const navigate = useNavigate()
  goTo = (path) => navigate(path)
  return null
}

function renderAt(path: string, api: SignInApi) {
  return renderWithQueries(
    <StrictMode>
      <MemoryRouter initialEntries={[path]}>
        <SessionBar api={api} />
        <Routes>
          <Route path="sign-in" element={<SignInPage api={api} />} />
          <Route index element={<h2>Start</h2>} />
          <Route path="partner" element={<h2>Partner</h2>} />
        </Routes>
        <Where />
        <AddressBar />
      </MemoryRouter>
    </StrictMode>,
  )
}

describe('requesting a sign-in link', () => {
  it('[FE_5_2] asks for an email without sending anything', async () => {
    const requestSignInLink = vi.fn(() => Promise.resolve())
    renderAt('/sign-in', fakeApi({ requestSignInLink }))
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Send sign-in link' }))

    expect(screen.getByText('Enter your email.')).toBeInTheDocument()
    expect(requestSignInLink).not.toHaveBeenCalled()
  })

  it('[FE_5_2] says to wait when too many links were requested', async () => {
    renderAt(
      '/sign-in',
      fakeApi({ requestSignInLink: () => Promise.reject(apiError(429, 'too_many_requests')) }),
    )
    const user = userEvent.setup()

    await user.type(await screen.findByLabelText('Email'), 'ada@example.com')
    await user.click(screen.getByRole('button', { name: 'Send sign-in link' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Too many sign-in links were requested. Try again later.',
    )
  })

  it('[FE_11_4] sends the email and says the link was sent if the email belongs to a user', async () => {
    const requestSignInLink = vi.fn(() => Promise.resolve())
    renderAt('/sign-in', fakeApi({ requestSignInLink }))
    const user = userEvent.setup()

    await user.type(await screen.findByLabelText('Email'), ' ada@example.com ')
    await user.click(screen.getByRole('button', { name: 'Send sign-in link' }))

    expect(await screen.findByRole('status')).toHaveTextContent(
      'If ada@example.com belongs to a user, we sent a sign-in link to it. It works once, for a limited time.',
    )
    expect(requestSignInLink).toHaveBeenCalledExactlyOnceWith('ada@example.com')
  })
})

describe('opening a sign-in link', () => {
  it('[FE_5_2] explains an expired or used link and offers to request another', async () => {
    renderAt(
      '/sign-in#token=used',
      fakeApi({ signIn: () => Promise.reject(apiError(401, 'invalid_sign_in_link')) }),
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This sign-in link has expired or was already used. Request a new one below.',
    )
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/sign-in$/)
    expect(screen.getByRole('button', { name: 'Send sign-in link' })).toBeInTheDocument()
  })

  it('[FE_5_3] signs in once with the token, removes it from the address, and opens the start of the app', async () => {
    const signIn = vi.fn(() => Promise.resolve(ada))
    renderAt('/sign-in#token=link-token', fakeApi({ signIn }))

    expect(await screen.findByRole('heading', { name: 'Start' })).toBeInTheDocument()
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/$/)
    expect(signIn).toHaveBeenCalledExactlyOnceWith('link-token')
    expect(await screen.findByText('Signed in as ada@example.com')).toBeInTheDocument()
  })

  it('[FE_11_1] signs in with a link pasted into the address bar of the open page, sending each token once', async () => {
    const signIn = vi.fn((token: string) =>
      token === 'used' ? Promise.reject(apiError(401, 'invalid_sign_in_link')) : Promise.resolve(ada),
    )
    renderAt('/sign-in', fakeApi({ signIn }))
    expect(await screen.findByRole('button', { name: 'Send sign-in link' })).toBeInTheDocument()

    act(() => goTo('/sign-in#token=used'))
    expect(await screen.findByRole('alert')).toHaveTextContent('This sign-in link has expired')
    act(() => goTo('/sign-in#token=used'))
    act(() => goTo('/sign-in#token=demo-link'))

    expect(await screen.findByRole('heading', { name: 'Start' })).toBeInTheDocument()
    expect(signIn.mock.calls).toEqual([['used'], ['demo-link']])
  })
})

describe('the session', () => {
  it('[FE_5_2] offers to sign in when signed out', async () => {
    renderAt('/partner', fakeApi())

    expect(await screen.findByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/sign-in')
  })

  it('[FE_5_2] keeps the session of the cookie and signs out with its CSRF token', async () => {
    const signOut = vi.fn(() => Promise.resolve())
    renderAt('/partner', fakeApi({ getCurrentUser: () => Promise.resolve(ada), signOut }))
    const user = userEvent.setup()

    expect(await screen.findByText('Signed in as ada@example.com')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Sign out' }))

    expect(await screen.findByRole('link', { name: 'Sign in' })).toBeInTheDocument()
    expect(signOut).toHaveBeenCalledExactlyOnceWith('csrf-1')
  })

  it('[FE_5_2] says so when signing out fails, and stays signed in', async () => {
    renderAt(
      '/partner',
      fakeApi({
        getCurrentUser: () => Promise.resolve(ada),
        signOut: () => Promise.reject(apiError(403, 'invalid_csrf_token')),
      }),
    )
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Sign out' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not sign out')
    expect(screen.getByText('Signed in as ada@example.com')).toBeInTheDocument()
  })

  it('[FE_5_2] shows nothing about the session when the API cannot say who is signed in', async () => {
    renderAt(
      '/partner',
      fakeApi({ getCurrentUser: () => Promise.reject(apiError(500, 'internal_server_error')) }),
    )

    await waitFor(() => expect(screen.queryByText(/Signed in/)).not.toBeInTheDocument())
    expect(screen.queryByRole('button', { name: 'Sign out' })).not.toBeInTheDocument()
  })

  it("[FE_5_6] forgets the partner's data when signing out, so the next user never sees it", async () => {
    const view = renderAt('/partner', fakeApi({ getCurrentUser: () => Promise.resolve(ada) }))
    view.client.setQueryData(['members', 'page', null], { items: ['Acme customer'] })
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Sign out' }))

    expect(await screen.findByRole('link', { name: 'Sign in' })).toBeInTheDocument()
    expect(view.client.getQueryData(['members', 'page', null])).toBeUndefined()
  })

  it("[FE_5_6] forgets the previous user's data when signing in", async () => {
    const view = renderAt('/sign-in#token=link-1', fakeApi())
    view.client.setQueryData(['apiKeys'], ['a key of another partner'])

    expect(await screen.findByText('Signed in as ada@example.com')).toBeInTheDocument()
    expect(view.client.getQueryData(['apiKeys'])).toBeUndefined()
  })
})
