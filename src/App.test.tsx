import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { App } from './App.tsx'
import type { ApiClient } from './api/client.ts'

function fakeApi(overrides: Partial<ApiClient> = {}): ApiClient {
  const unused = () => Promise.reject(new Error('not used in this test'))
  return {
    getHealth: () => Promise.resolve({ status: 'ok' }),
    listMembers: unused,
    getMember: unused,
    listMemberWallets: unused,
    createMember: unused,
    ...overrides,
  }
}

describe('App', () => {
  it('renders the application title', () => {
    render(<App api={fakeApi()} />)

    expect(
      screen.getByRole('heading', { level: 1, name: 'Loyalty Engine' }),
    ).toBeInTheDocument()
  })

  it('shows the members', async () => {
    render(
      <App
        api={fakeApi({
          listMembers: () =>
            Promise.resolve({
              items: [{ id: 'ada', name: 'Ada Lovelace', email: 'ada@example.com', wallets: [] }],
              total: 1,
              pages: { first: null, prev: null, next: null, last: null },
            }),
        })}
      />,
    )

    expect(await screen.findByText('Ada Lovelace')).toBeInTheDocument()
  })

  it('shows the API status', async () => {
    render(<App api={fakeApi()} />)

    expect(await screen.findByText('API available')).toBeInTheDocument()
  })

  it('opens the details of a selected member and goes back to the list', async () => {
    const user = userEvent.setup()
    const ada = { id: 'ada', name: 'Ada Lovelace', email: 'ada@example.com', wallets: [] }
    render(
      <App
        api={fakeApi({
          listMembers: () =>
            Promise.resolve({
              items: [ada],
              total: 1,
              pages: { first: null, prev: null, next: null, last: null },
            }),
          getMember: () => Promise.resolve(ada),
          listMemberWallets: () =>
            Promise.resolve({
              items: [],
              total: 0,
              pages: { first: null, prev: null, next: null, last: null },
            }),
        })}
      />,
    )

    await user.click(await screen.findByRole('button', { name: 'Ada Lovelace' }))

    expect(await screen.findByText('ada@example.com')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Members' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Back to members' }))

    expect(await screen.findByRole('heading', { name: 'Members' })).toBeInTheDocument()
  })

  it('keeps the members page when going back from the details', async () => {
    const user = userEvent.setup()
    const member = (id: string, name: string) => ({ id, name, email: `${id}@example.com`, wallets: [] })
    const page = (number: number) => ({ number, size: 1 })
    render(
      <App
        api={fakeApi({
          listMembers: (requested) =>
            Promise.resolve(
              requested?.number === 2
                ? {
                    items: [member('alan', 'Alan Turing')],
                    total: 2,
                    pages: { first: page(1), prev: page(1), next: null, last: page(2) },
                  }
                : {
                    items: [member('ada', 'Ada Lovelace')],
                    total: 2,
                    pages: { first: page(1), prev: null, next: page(2), last: page(2) },
                  },
            ),
          getMember: () => Promise.resolve(member('alan', 'Alan Turing')),
          listMemberWallets: () =>
            Promise.resolve({
              items: [],
              total: 0,
              pages: { first: null, prev: null, next: null, last: null },
            }),
        })}
      />,
    )

    await user.click((await screen.findAllByRole('button', { name: 'Next' }))[0]!)
    await user.click(await screen.findByRole('button', { name: 'Alan Turing' }))
    await user.click(await screen.findByRole('button', { name: 'Back to members' }))

    expect(await screen.findByRole('button', { name: 'Alan Turing' })).toBeInTheDocument()
    expect(screen.getAllByText('Page 2 of 2 · 2 members')).toHaveLength(2)
  })

  it('reloads the members after one is created', async () => {
    const user = userEvent.setup()
    const ada = { id: 'ada', name: 'Ada Lovelace', email: 'ada@example.com', wallets: [] }
    let created = false
    render(
      <App
        api={fakeApi({
          listMembers: () =>
            Promise.resolve({
              items: created ? [ada] : [],
              total: created ? 1 : 0,
              pages: { first: null, prev: null, next: null, last: null },
            }),
          createMember: () => {
            created = true
            return Promise.resolve(ada)
          },
        })}
      />,
    )

    expect(await screen.findByText('No members yet.')).toBeInTheDocument()

    await user.type(screen.getByLabelText('Name'), 'Ada Lovelace')
    await user.type(screen.getByLabelText('Email'), 'ada@example.com')
    await user.click(screen.getByRole('button', { name: 'Create member' }))

    expect(await screen.findByRole('button', { name: 'Ada Lovelace' })).toBeInTheDocument()
  })
})
