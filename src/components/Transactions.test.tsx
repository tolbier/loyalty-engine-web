import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { NetworkError } from '../api/errors.ts'
import type { Collection, Page, PartnerTransaction } from '../api/types.ts'
import { renderWithQueries } from '../test/renderWithQueries.tsx'
import { Transactions } from './Transactions.tsx'

const transaction = (n: number, overrides: Partial<PartnerTransaction> = {}): PartnerTransaction => ({
  id: `t-${n}`,
  kind: 'earn',
  externalReference: null,
  reason: null,
  insertedAt: `2026-12-0${n}T10:00:00Z`,
  entries: [],
  accounts: [],
  points: [{ amount: 10 * n, currency: 'ACME' }],
  reverses: null,
  member: { id: `m-${n}`, customerReference: `C-${n}`, name: `Member ${n}` },
  ...overrides,
})

const twoPages: Collection<PartnerTransaction> = {
  items: [transaction(2, { kind: 'redeem', points: [{ amount: -20, currency: 'ACME' }] }), transaction(1)],
  total: 3,
  pages: {
    first: { number: 1, size: 2 },
    prev: null,
    next: { number: 2, size: 2 },
    last: { number: 2, size: 2 },
  },
}

function setup(listTransactions: (page?: Page) => Promise<Collection<PartnerTransaction>>, page?: Page) {
  const user = userEvent.setup()
  const onSelect = vi.fn()
  const onPageChange = vi.fn()
  renderWithQueries(
    <Transactions
      listTransactions={listTransactions}
      page={page}
      onPageChange={onPageChange}
      onSelect={onSelect}
    />,
  )
  return { user, onSelect, onPageChange }
}

describe('Transactions', () => {
  it("[FE_7_15] lists the requested page of the partner's transactions, newest first, with the points each moved", async () => {
    const listTransactions = vi.fn(() => Promise.resolve(twoPages))
    setup(listTransactions, { number: 1, size: 2 })

    const table = await screen.findByRole('table', { name: 'Transactions' })
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows.map((row) => within(row).getAllByRole('cell')[1]?.textContent)).toEqual([
      'Redemption',
      'Earn',
    ])
    expect(within(rows[0]!).getByText('-20 ACME')).toBeInTheDocument()
    expect(listTransactions).toHaveBeenCalledWith({ number: 1, size: 2 })
    expect(screen.getAllByText('3 transactions')[0]).toBeInTheDocument()
  })

  it('[FE_7_15] says when there are no transactions yet', async () => {
    setup(() =>
      Promise.resolve({ items: [], total: 0, pages: { first: null, prev: null, next: null, last: null } }),
    )
    expect(await screen.findByText('No transactions yet.')).toBeInTheDocument()
  })

  it('[FE_7_15] shows an error when the transactions cannot be loaded', async () => {
    setup(() => Promise.reject(new NetworkError()))

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load transactions')
  })

  it("[FE_7_17] names each transaction's member by their customer reference and name, in two columns under Member, and opens them", async () => {
    const { user, onSelect, onPageChange } = setup(() => Promise.resolve(twoPages))

    const table = await screen.findByRole('table', { name: 'Transactions' })
    expect(within(table).getByRole('columnheader', { name: 'Member' })).toHaveAttribute('colspan', '2')
    const first = within(table).getAllByRole('row')[1]!
    const [, , , reference, name] = within(first).getAllByRole('cell')
    const member = within(reference!).getByRole('button', { name: 'View member C-2' })
    expect(member).toHaveTextContent('C-2')
    expect(name).toHaveTextContent('Member 2')
    expect(within(table).queryByRole('button', { name: 'View member' })).not.toBeInTheDocument()

    await user.click(member)
    expect(onSelect).toHaveBeenCalledWith('m-2')

    await user.click(screen.getAllByRole('button', { name: 'Next page' })[0]!)
    expect(onPageChange).toHaveBeenCalledWith({ number: 2, size: 2 })
  })
})
