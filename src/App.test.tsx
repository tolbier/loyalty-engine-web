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

  it('shows the API status', async () => {
    render(<App api={fakeApi()} />)

    expect(await screen.findByText('API available')).toBeInTheDocument()
  })
})
