import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { NetworkError } from '../api/errors.ts'
import type { Collection, MemberMovement, Page } from '../api/types.ts'
import { renderWithQueries } from '../test/renderWithQueries.tsx'
import { OwnMovements } from './OwnMovements.tsx'

const movement = (n: number, overrides: Partial<MemberMovement> = {}): MemberMovement => ({
  id: `t-${n}`,
  kind: 'earn',
  amount: 10 * n,
  partnerName: 'Acme',
  programName: 'Acme Points',
  currency: 'ACME',
  reason: null,
  insertedAt: `2026-12-0${n}T10:00:00Z`,
  ...overrides,
})

const twoPages: Collection<MemberMovement> = {
  items: [
    movement(3, { kind: 'reversal', amount: 20, reason: 'refund' }),
    movement(2, {
      kind: 'redeem',
      amount: -20,
      partnerName: 'Globex',
      programName: 'Globex Miles',
      currency: 'GLX',
    }),
  ],
  total: 3,
  pages: {
    first: { number: 1, size: 2 },
    prev: null,
    next: { number: 2, size: 2 },
    last: { number: 2, size: 2 },
  },
}

const noPages = { first: null, prev: null, next: null, last: null }

function setup(listOwnMovements: (page?: Page) => Promise<Collection<MemberMovement>>, page?: Page) {
  const user = userEvent.setup()
  const onPageChange = vi.fn()
  renderWithQueries(
    <OwnMovements listOwnMovements={listOwnMovements} page={page} onPageChange={onPageChange} />,
  )
  return { user, onPageChange }
}

describe('OwnMovements', () => {
  it("[FE_9_2] lists the requested page of the member's movements in every program, newest first", async () => {
    const listOwnMovements = vi.fn(() => Promise.resolve(twoPages))
    setup(listOwnMovements, { number: 1, size: 2 })

    const table = await screen.findByRole('table', { name: 'History' })
    const rows = within(table).getAllByRole('row').slice(1)
    expect(
      rows.map((row) =>
        within(row)
          .getAllByRole('cell')
          .slice(1)
          .map((cell) => cell.textContent),
      ),
    ).toEqual([
      ['Reversal', '+20 ACME', 'Acme Points Acme', 'refund'],
      ['Redemption', '-20 GLX', 'Globex Miles Globex', ''],
    ])
    expect(listOwnMovements).toHaveBeenCalledWith({ number: 1, size: 2 })
    expect(screen.getAllByText('3 movements')[0]).toBeInTheDocument()
  })

  it('[FE_9_2] asks the parent for the next page', async () => {
    const { user, onPageChange } = setup(() => Promise.resolve(twoPages))

    await screen.findByRole('table', { name: 'History' })
    await user.click(screen.getAllByRole('button', { name: 'Next page' })[0]!)
    expect(onPageChange).toHaveBeenCalledWith({ number: 2, size: 2 })
  })

  it('[FE_9_2] says so when the member has no movements yet', async () => {
    setup(() => Promise.resolve({ items: [], total: 0, pages: noPages }))

    expect(await screen.findByText('No movements yet.')).toBeInTheDocument()
  })

  it('[FE_9_2] says so when the history cannot be loaded', async () => {
    setup(() => Promise.reject(new NetworkError()))

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load history')
  })
})
