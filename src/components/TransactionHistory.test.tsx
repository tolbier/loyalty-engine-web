import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ApiError, NetworkError } from '../api/errors.ts'
import type { Collection, Page, Reversal, Transaction } from '../api/types.ts'
import { renderWithQueries } from '../test/renderWithQueries.tsx'
import { TransactionHistory } from './TransactionHistory.tsx'

type Reverse = (id: string, reversal: Reversal, key: string) => Promise<Transaction>

function transaction(overrides: Partial<Transaction>): Transaction {
  return {
    id: 't-1',
    kind: 'earn',
    externalReference: null,
    reason: null,
    insertedAt: '2026-12-04T10:00:00Z',
    entries: [],
    accounts: [],
    points: [{ amount: 100, currency: 'DEMO' }],
    reverses: null,
    ...overrides,
  }
}

const earn = transaction({ id: 't-1', externalReference: 'order-42' })
const redeem = transaction({ id: 't-2', kind: 'redeem', points: [{ amount: -30, currency: 'DEMO' }] })

function collection(items: Transaction[], pages: Partial<Collection<Transaction>['pages']> = {}) {
  return { items, total: items.length, pages: { first: null, prev: null, next: null, last: null, ...pages } }
}

function setup({
  list = () => Promise.resolve(collection([redeem, earn])),
  reverse = () =>
    Promise.resolve(transaction({ id: 't-3', kind: 'reversal', reason: 'refund', reverses: 't-1' })),
}: {
  list?: (walletId: string, page?: Page) => Promise<Collection<Transaction>>
  reverse?: Reverse
} = {}) {
  const user = userEvent.setup()
  const listWalletTransactions = vi.fn(list)
  const reverseTransaction = vi.fn(reverse)
  const onReversed = vi.fn()
  renderWithQueries(
    <TransactionHistory
      walletId="w-1"
      listWalletTransactions={listWalletTransactions}
      reverseTransaction={reverseTransaction}
      onReversed={onReversed}
    />,
  )
  return { user, listWalletTransactions, reverseTransaction, onReversed }
}

function apiError(status: number, code: string) {
  return new ApiError(status, [{ status, code, title: 'Unprocessable Content' }])
}

describe('TransactionHistory', () => {
  it("[FE_4_4] lists the wallet's transactions with their signed points, reference, and reason", async () => {
    setup({
      list: () =>
        Promise.resolve(
          collection([
            transaction({
              id: 't-3',
              kind: 'reversal',
              reason: 'refund',
              reverses: 't-1',
              points: [{ amount: -100, currency: 'DEMO' }],
            }),
            redeem,
            earn,
          ]),
        ),
    })

    const rows = within(await screen.findByRole('table', { name: 'Transactions' }))
      .getAllByRole('row')
      .slice(1)
    expect(
      rows.map((r) =>
        within(r)
          .getAllByRole('cell')
          .slice(1, 5)
          .map((c) => c.textContent),
      ),
    ).toEqual([
      ['Reversal', '-100 DEMO', '', 'Refund'],
      ['Redemption', '-30 DEMO', '', ''],
      ['Earn', '+100 DEMO', 'order-42', ''],
    ])
  })

  it('[FE_4_4] offers no reversal for a reversal, nor for a transaction it reversed', async () => {
    setup({
      list: () =>
        Promise.resolve(
          collection([
            transaction({ id: 't-3', kind: 'reversal', reverses: 't-1', reason: 'refund' }),
            redeem,
            earn,
          ]),
        ),
    })

    await screen.findByRole('table', { name: 'Transactions' })
    expect(screen.getAllByRole('button', { name: /^Reverse/ })).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Reverse transaction t-2' })).toBeInTheDocument()
    expect(screen.getByText('Reversed')).toBeInTheDocument()
  })

  it('[FE_4_4] says when the wallet has no transactions', async () => {
    setup({ list: () => Promise.resolve(collection([])) })

    expect(await screen.findByText('No transactions yet.')).toBeInTheDocument()
  })

  it('[FE_4_4] shows an error when the history cannot be loaded', async () => {
    setup({ list: () => Promise.reject(new NetworkError({ cause: new TypeError('offline') })) })

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not load the transactions: the API could not be reached.',
    )
  })

  it('[FE_4_4] reverses a transaction with a reason and an external reference, then reports it', async () => {
    const { user, reverseTransaction, onReversed } = setup()

    await user.click(await screen.findByRole('button', { name: 'Reverse transaction t-1' }))
    await user.selectOptions(screen.getByLabelText('Reason'), 'refund')
    await user.type(screen.getByLabelText('External reference (optional)'), ' rma-7 ')
    await user.click(screen.getByRole('button', { name: 'Confirm reversal' }))

    expect(reverseTransaction).toHaveBeenCalledWith(
      't-1',
      { reason: 'refund', externalReference: 'rma-7' },
      expect.any(String),
    )
    expect(await screen.findByRole('status')).toHaveTextContent('Transaction t-1 was reversed.')
    expect(onReversed).toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Confirm reversal' })).not.toBeInTheDocument()
  })

  it('[FE_4_4] requires a reason', async () => {
    const { user, reverseTransaction } = setup()

    await user.click(await screen.findByRole('button', { name: 'Reverse transaction t-1' }))
    await user.click(screen.getByRole('button', { name: 'Confirm reversal' }))

    expect(screen.getByText('Choose a reason.')).toBeInTheDocument()
    expect(reverseTransaction).not.toHaveBeenCalled()
  })

  it('[FE_4_4] cancels a reversal without sending it', async () => {
    const { user, reverseTransaction } = setup()

    await user.click(await screen.findByRole('button', { name: 'Reverse transaction t-1' }))
    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(screen.queryByLabelText('Reason')).not.toBeInTheDocument()
    expect(reverseTransaction).not.toHaveBeenCalled()
  })

  it('[FE_4_4] disables the confirmation while the reversal is pending', async () => {
    const { user, reverseTransaction } = setup({ reverse: () => new Promise(() => {}) })

    await user.click(await screen.findByRole('button', { name: 'Reverse transaction t-1' }))
    await user.selectOptions(screen.getByLabelText('Reason'), 'correction')
    await user.click(screen.getByRole('button', { name: 'Confirm reversal' }))

    expect(screen.getByRole('button', { name: 'Reversing…' })).toBeDisabled()
    expect(reverseTransaction).toHaveBeenCalledTimes(1)
  })

  it('[FE_7_12] requests the next page', async () => {
    const list = vi.fn((_walletId: string, page?: Page) =>
      Promise.resolve(
        page
          ? collection([redeem], { prev: { number: 1, size: 1 } })
          : collection([earn], { next: { number: 2, size: 1 }, last: { number: 2, size: 1 } }),
      ),
    )
    const { user } = setup({ list })

    await user.click(await screen.findByRole('button', { name: 'Next page' }))

    expect(await screen.findByRole('button', { name: 'Reverse transaction t-2' })).toBeInTheDocument()
    expect(list).toHaveBeenLastCalledWith('w-1', { number: 2, size: 1 })
  })

  for (const [code, message] of [
    ['insufficient_balance', 'The member already spent these points, so they cannot be taken back.'],
    ['already_reversed', 'This transaction is already reversed.'],
    ['not_reversible', 'A reversal cannot be reversed.'],
  ]) {
    it(`[FE_4_4] explains the domain error ${code}`, async () => {
      const { user } = setup({ reverse: () => Promise.reject(apiError(422, code!)) })

      await user.click(await screen.findByRole('button', { name: 'Reverse transaction t-1' }))
      await user.selectOptions(screen.getByLabelText('Reason'), 'refund')
      await user.click(screen.getByRole('button', { name: 'Confirm reversal' }))

      expect(await screen.findByRole('alert')).toHaveTextContent(message!)
    })
  }

  it('[FE_4_4] reuses the intent key when the user retries a failed reversal', async () => {
    const reverse = vi
      .fn<Reverse>()
      .mockRejectedValueOnce(new NetworkError({ cause: new TypeError('offline') }))
      .mockResolvedValueOnce(transaction({ id: 't-3', kind: 'reversal', reverses: 't-1', reason: 'refund' }))
    const { user } = setup({ reverse })

    await user.click(await screen.findByRole('button', { name: 'Reverse transaction t-1' }))
    await user.selectOptions(screen.getByLabelText('Reason'), 'refund')
    await user.click(screen.getByRole('button', { name: 'Confirm reversal' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not reverse the transaction')
    await user.click(screen.getByRole('button', { name: 'Confirm reversal' }))

    await screen.findByRole('status')
    expect(reverse.mock.calls[1]![2]).toBe(reverse.mock.calls[0]![2])
  })

  it('[FE_7_3] marks the reversal as dangerous and the missing reason as an error', async () => {
    const { user } = setup()

    await user.click(await screen.findByRole('button', { name: 'Reverse transaction t-1' }))
    const confirm = screen.getByRole('button', { name: 'Confirm reversal' })
    expect(confirm).toHaveClass('button--danger')
    await user.click(confirm)

    expect(screen.getByText('Choose a reason.')).toHaveClass('field-error')
  })
})
