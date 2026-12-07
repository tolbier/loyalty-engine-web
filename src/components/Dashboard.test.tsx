import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { NetworkError } from '../api/errors.ts'
import type { Activity, ActivityTransaction } from '../api/types.ts'
import { renderWithQueries } from '../test/renderWithQueries.tsx'
import { statsOf } from '../test/stats.ts'
import { LatestTransactions, Overview } from './Dashboard.tsx'

const transaction = (n: number, overrides: Partial<ActivityTransaction> = {}): ActivityTransaction => ({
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

const activity: Activity = {
  memberCount: 12,
  programs: [
    { name: 'Acme Points', currency: 'ACME', earned: 500, redeemed: 120, outstanding: 380 },
    { name: 'Acme Miles', currency: 'MILES', earned: 0, redeemed: 0, outstanding: 0 },
  ],
  latestTransactions: [
    transaction(2, { kind: 'redeem', points: [{ amount: -20, currency: 'ACME' }] }),
    transaction(1),
  ],
}

function setup(getActivity: () => Promise<Activity>) {
  const user = userEvent.setup()
  const onSelect = vi.fn()
  renderWithQueries(
    <>
      <Overview getActivity={getActivity} />
      <LatestTransactions getActivity={getActivity} onSelect={onSelect} />
    </>,
  )
  return { user, onSelect }
}

describe('Overview and LatestTransactions', () => {
  it('shows the number of members, and a card per program with its points earned, redeemed, and outstanding', async () => {
    setup(() => Promise.resolve(activity))

    expect(statsOf(await screen.findByRole('list', { name: 'Totals' }))).toEqual([['Members', '12']])
    expect(statsOf(screen.getByRole('list', { name: 'Acme Points (ACME)' }))).toEqual([
      ['Earned', '500'],
      ['Redeemed', '120'],
      ['Outstanding', '380'],
    ])
    expect(statsOf(screen.getByRole('list', { name: 'Acme Miles (MILES)' }))).toEqual([
      ['Earned', '0'],
      ['Redeemed', '0'],
      ['Outstanding', '0'],
    ])
    expect(screen.getByRole('heading', { name: 'Acme Points (ACME)' })).toBeInTheDocument()
    expect(screen.queryByRole('table', { name: 'Points per program' })).not.toBeInTheDocument()
  })

  it('lists the latest transactions, newest first, with the points each moved', async () => {
    setup(() => Promise.resolve(activity))

    const latest = await screen.findByRole('table', { name: 'Latest transactions' })
    const rows = within(latest).getAllByRole('row').slice(1)
    expect(rows.map((row) => within(row).getAllByRole('cell')[1]?.textContent)).toEqual([
      'Redemption',
      'Earn',
    ])
    expect(within(rows[0]!).getByText('-20 ACME')).toBeInTheDocument()
  })

  it("opens a latest transaction's member", async () => {
    const { user, onSelect } = setup(() => Promise.resolve(activity))

    const latest = await screen.findByRole('table', { name: 'Latest transactions' })
    await user.click(within(latest).getAllByRole('button', { name: 'View member' })[0]!)

    expect(onSelect).toHaveBeenCalledWith('m-2')
  })

  it('says when there are no members or transactions yet', async () => {
    setup(() => Promise.resolve({ memberCount: 1, programs: [], latestTransactions: [] }))

    expect(statsOf(await screen.findByRole('list', { name: 'Totals' }))).toEqual([['Members', '1']])
    expect(screen.getByText('No transactions yet.')).toBeInTheDocument()
  })

  it('shows an error when the overview cannot be loaded', async () => {
    setup(() => Promise.reject(new NetworkError({ cause: new TypeError('offline') })))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not load the overview: the API could not be reached.',
    )
  })
})
