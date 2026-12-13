import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { NetworkError } from '../api/errors.ts'
import type { MemberAccount } from '../api/types.ts'
import { renderWithQueries } from '../test/renderWithQueries.tsx'
import { OwnBalances } from './OwnBalances.tsx'

const accounts: MemberAccount[] = [
  { partnerName: 'Acme', programName: 'Acme Points', currency: 'ACME', balance: 1250 },
  { partnerName: 'Globex', programName: 'Globex Miles', currency: 'GLX', balance: 7 },
]

describe('OwnBalances', () => {
  it("[FE_9_2] shows the member's balance in every program, with its partner and currency", async () => {
    renderWithQueries(<OwnBalances listOwnAccounts={() => Promise.resolve(accounts)} />)

    const table = await screen.findByRole('table', { name: 'Balances' })
    const rows = within(table).getAllByRole('row').slice(1)
    expect(
      rows.map((row) =>
        within(row)
          .getAllByRole('cell')
          .map((cell) => cell.textContent),
      ),
    ).toEqual([
      ['Acme Points Acme', '1,250 ACME'],
      ['Globex Miles Globex', '7 GLX'],
    ])
  })

  it('[FE_9_2] says so when the member has no points yet', async () => {
    renderWithQueries(<OwnBalances listOwnAccounts={() => Promise.resolve([])} />)

    expect(await screen.findByText('No points yet.')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('[FE_9_2] says so when the balances cannot be loaded', async () => {
    renderWithQueries(<OwnBalances listOwnAccounts={() => Promise.reject(new NetworkError())} />)

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load balances')
  })
})
