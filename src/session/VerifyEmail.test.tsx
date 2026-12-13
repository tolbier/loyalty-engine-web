import { act, screen, waitFor } from '@testing-library/react'
import { StrictMode } from 'react'
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/errors.ts'
import { queryKeys } from '../queries/keys.ts'
import { renderWithQueries } from '../test/renderWithQueries.tsx'
import { VerifyEmailPage } from './VerifyEmailPage.tsx'

const apiError = (status: number, code: string) => new ApiError(status, [{ status, code, title: 'Error' }])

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

function renderAt(path: string, verifyEmail: (token: string) => Promise<void>) {
  return renderWithQueries(
    <StrictMode>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="verify-email" element={<VerifyEmailPage api={{ verifyEmail }} />} />
        </Routes>
        <Where />
        <AddressBar />
      </MemoryRouter>
    </StrictMode>,
  )
}

describe('verifying another email', () => {
  it("[FE_9_3] sends the link's token once, drops it from the address, and refreshes the wallet", async () => {
    const verifyEmail = vi.fn(() => Promise.resolve())
    const { client } = renderAt('/verify-email#token=secret-1', verifyEmail)
    client.setQueryData(queryKeys.wallet.accounts, [])

    expect(await screen.findByRole('status')).toHaveTextContent('Your email is verified.')
    expect(screen.getByRole('link', { name: 'wallet' })).toHaveAttribute('href', '/wallet')
    expect(verifyEmail).toHaveBeenCalledTimes(1)
    expect(verifyEmail).toHaveBeenCalledWith('secret-1')
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/verify-email$/)
    await waitFor(() => expect(client.getQueryState(queryKeys.wallet.accounts)?.isInvalidated).toBe(true))
  })

  it('[FE_9_3] says so when the link has expired or was already used', async () => {
    renderAt('/verify-email#token=used', () => Promise.reject(apiError(401, 'invalid_verification_link')))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This link has expired or was already used. Add the email again from your wallet.',
    )
  })

  it('[FE_9_3] says so when the email cannot be verified for another reason', async () => {
    renderAt('/verify-email#token=t', () => Promise.reject(apiError(500, 'internal_server_error')))

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not verify the email')
  })

  it('[FE_9_3] asks for the link when the page is opened without a token, and sends nothing', async () => {
    const verifyEmail = vi.fn(() => Promise.resolve())
    renderAt('/verify-email', verifyEmail)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This page needs the link from the verification email.',
    )
    expect(verifyEmail).not.toHaveBeenCalled()
  })

  it('[FE_11_1] verifies with a link pasted into the address bar of the open page, sending its token once', async () => {
    const verifyEmail = vi.fn(() => Promise.resolve())
    renderAt('/verify-email', verifyEmail)
    expect(await screen.findByRole('alert')).toHaveTextContent('This page needs the link')

    act(() => goTo('/verify-email#token=secret-2'))

    expect(await screen.findByRole('status')).toHaveTextContent('Your email is verified.')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(verifyEmail).toHaveBeenCalledExactlyOnceWith('secret-2')
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/verify-email$/)
  })
})
