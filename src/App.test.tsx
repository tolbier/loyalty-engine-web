import { render, screen } from '@testing-library/react'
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
})
