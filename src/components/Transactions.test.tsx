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
  memberId: `m-${n}`,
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
  it("lists the requested page of the partner's transactions, newest first, with the points each moved", async () => {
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

  it('pages through the transactions and opens their members', async () => {
    const { user, onSelect, onPageChange } = setup(() => Promise.resolve(twoPages))

    const table = await screen.findByRole('table', { name: 'Transactions' })
    await user.click(within(table).getAllByRole('button', { name: 'View member' })[0]!)
    expect(onSelect).toHaveBeenCalledWith('m-2')

    await user.click(screen.getAllByRole('button', { name: 'Next page' })[0]!)
    expect(onPageChange).toHaveBeenCalledWith({ number: 2, size: 2 })
  })

  it('says when there are no transactions yet', async () => {
    setup(() =>
      Promise.resolve({ items: [], total: 0, pages: { first: null, prev: null, next: null, last: null } }),
    )
    expect(await screen.findByText('No transactions yet.')).toBeInTheDocument()
  })

  it('shows an error when the transactions cannot be loaded', async () => {
    setup(() => Promise.reject(new NetworkError()))

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load transactions')
  })
})
