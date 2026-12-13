import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ApiError, NetworkError } from '../api/errors.ts'
import type { Movement, Program, Transaction, Wallet } from '../api/types.ts'
import { renderWithQueries } from '../test/renderWithQueries.tsx'
import { TransactionForm } from './TransactionForm.tsx'

type Move = (walletId: string, movement: Movement, key: string) => Promise<Transaction>

const wallets: Wallet[] = [
  { id: 'w-1', memberId: 'ada', accounts: [{ currency: 'DEMO', balance: 120 }] },
  { id: 'w-2', memberId: 'ada', accounts: [] },
]

const programs: Program[] = [
  { id: 'p-1', name: 'Demo Points', currency: 'DEMO' },
  { id: 'p-2', name: 'Demo Miles', currency: 'MILES' },
]

const earned: Transaction = {
  id: 't-1',
  kind: 'earn',
  externalReference: null,
  reason: null,
  insertedAt: '2026-12-04T10:00:00Z',
  entries: [],
  accounts: [{ currency: 'DEMO', balance: 220 }],
  points: [],
  reverses: null,
}

function domainError(code: string, pointer?: string, detail?: string) {
  return new ApiError(422, [{ status: 422, code, title: 'Unprocessable Content', detail, pointer }])
}

function setup({
  memberWallets = wallets,
  earnPoints = () => Promise.resolve(earned),
  redeemPoints = () => Promise.resolve({ ...earned, kind: 'redeem' }),
}: {
  memberWallets?: Wallet[]
  earnPoints?: Move
  redeemPoints?: Move
} = {}) {
  const user = userEvent.setup()
  const earn = vi.fn(earnPoints)
  const redeem = vi.fn(redeemPoints)
  const onMoved = vi.fn()
  renderWithQueries(
    <TransactionForm
      wallets={memberWallets}
      programs={programs}
      earnPoints={earn}
      redeemPoints={redeem}
      onMoved={onMoved}
    />,
  )
  const amount = async (value: string) => {
    await user.clear(screen.getByLabelText('Amount'))
    if (value) await user.type(screen.getByLabelText('Amount'), value)
  }
  const submit = (name = 'Earn points') => user.click(screen.getByRole('button', { name }))
  return { user, earn, redeem, onMoved, amount, submit }
}

describe('TransactionForm', () => {
  it('[FE_4_3] redeems points with an external reference', async () => {
    const { user, redeem, amount, submit } = setup()

    await user.click(screen.getByLabelText('Redeem'))
    await amount('20')
    await user.type(screen.getByLabelText('External reference (optional)'), ' order-42 ')
    await submit('Redeem points')

    expect(redeem).toHaveBeenCalledWith(
      'w-1',
      { currency: 'DEMO', amount: 20, externalReference: 'order-42' },
      expect.any(String),
    )
  })

  it('[FE_5_4] earns points in the first wallet, in the first program, and reports the new balance', async () => {
    const { earn, onMoved, amount, submit } = setup()

    await amount('100')
    await submit()

    expect(earn).toHaveBeenCalledWith('w-1', { currency: 'DEMO', amount: 100 }, expect.any(String))
    expect(await screen.findByRole('status')).toHaveTextContent('Earned 100 DEMO. Balance: 220 DEMO.')
    expect(onMoved).toHaveBeenCalledWith(earned)
    expect(screen.getByLabelText('Amount')).toHaveValue('')
  })

  it('[FE_5_4] posts to the chosen wallet, even one with no account yet', async () => {
    const { user, earn, amount, submit } = setup()

    await user.selectOptions(screen.getByLabelText('Wallet'), 'w-2')
    await amount('5')
    await submit()

    expect(earn).toHaveBeenCalledWith('w-2', { currency: 'DEMO', amount: 5 }, expect.any(String))
  })

  it("[FE_5_4] offers the partner's programs and moves points in the chosen one", async () => {
    const { user, earn, amount, submit } = setup()

    expect(screen.getByRole('option', { name: 'Demo Points (DEMO)' })).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Program'), 'Demo Miles (MILES)')
    await amount('7')
    await submit()

    expect(earn).toHaveBeenCalledWith('w-1', { currency: 'MILES', amount: 7 }, expect.any(String))
  })

  it('[FE_7_18] offers no choice of a single wallet, and posts to it', async () => {
    const { earn, amount, submit } = setup({ memberWallets: wallets.slice(1) })

    expect(screen.queryByLabelText('Wallet')).not.toBeInTheDocument()
    await amount('5')
    await submit()

    expect(earn).toHaveBeenCalledWith('w-2', { currency: 'DEMO', amount: 5 }, expect.any(String))
  })

  for (const value of ['', '0', '-5', '1.5', '1e3', 'abc']) {
    it(`[FE_4_3] accepts only positive integers, so ${JSON.stringify(value)} is not sent`, async () => {
      const { earn, amount, submit } = setup()

      await amount(value)
      await submit()

      expect(screen.getByText('Enter a positive whole number of points.')).toBeInTheDocument()
      expect(earn).not.toHaveBeenCalled()
    })
  }

  it('[FE_4_3] disables the button while the request is pending, so it cannot be sent twice', async () => {
    const { earn, amount, submit } = setup({ earnPoints: () => new Promise(() => {}) })

    await amount('100')
    await submit()

    expect(screen.getByRole('button', { name: 'Sending…' })).toBeDisabled()
    expect(earn).toHaveBeenCalledTimes(1)
  })

  it('[FE_4_3] shows an insufficient balance', async () => {
    const { amount, submit, user } = setup({
      redeemPoints: () => Promise.reject(domainError('insufficient_balance')),
    })

    await user.click(screen.getByLabelText('Redeem'))
    await amount('500')
    await submit('Redeem points')

    expect(await screen.findByRole('alert')).toHaveTextContent('The wallet does not have enough points.')
  })

  it('[FE_4_3] shows attribute errors next to their field', async () => {
    const { amount, submit } = setup({
      earnPoints: () =>
        Promise.reject(domainError('too_large', '/data/attributes/amount', 'must be at most 1000000')),
    })

    await amount('9999999')
    await submit()

    expect(await screen.findByText('must be at most 1000000')).toBeInTheDocument()
    expect(screen.getByLabelText('Amount')).toHaveAttribute('aria-invalid', 'true')
  })

  it('[FE_4_3] reuses the intent key when the user retries after a failure', async () => {
    const earn = vi
      .fn<Move>()
      .mockRejectedValueOnce(new NetworkError({ cause: new TypeError('offline') }))
      .mockResolvedValueOnce(earned)
    const { amount, submit } = setup({ earnPoints: earn })

    await amount('100')
    await submit()
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not move the points')
    await submit()

    await screen.findByRole('status')
    expect(earn.mock.calls[1]![2]).toBe(earn.mock.calls[0]![2])
  })

  it('[FE_4_3] starts a new intent after a success and when the movement changes', async () => {
    const { earn, amount, submit } = setup()

    await amount('100')
    await submit()
    await screen.findByRole('status')
    await amount('100')
    await submit()
    await amount('7')
    await amount('100')
    await submit()

    const keys = earn.mock.calls.map((call) => call[2])
    expect(new Set(keys).size).toBe(3)
  })

  it('[FE_5_4] shows an unknown currency next to the program', async () => {
    const { amount, submit } = setup({
      earnPoints: () => Promise.reject(domainError('unknown_currency', '/data/attributes/currency')),
    })

    await amount('1')
    await submit()

    expect(await screen.findByText('No program uses this currency.')).toBeInTheDocument()
    expect(screen.getByLabelText('Program')).toHaveAccessibleDescription('No program uses this currency.')
  })
})
