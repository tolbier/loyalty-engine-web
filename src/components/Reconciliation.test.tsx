import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { NetworkError } from '../api/errors.ts'
import type { Reconciliation as Result } from '../api/types.ts'
import { renderWithQueries } from '../test/renderWithQueries.tsx'
import { Reconciliation } from './Reconciliation.tsx'

const rowsOf = (table: HTMLElement) =>
  Array.from(table.querySelectorAll('tbody tr')).map((row) =>
    Array.from(row.querySelectorAll('td')).map((cell) => cell.textContent),
  )

const consistent: Result = { reconciled: true, discrepancies: [] }

const inconsistent: Result = {
  reconciled: false,
  discrepancies: [
    {
      kind: 'balance_mismatch',
      subject: { type: 'accounts', id: 'a-1' },
      currency: 'ACME',
      expected: 70,
      actual: 75,
    },
    {
      kind: 'unbalanced_transaction',
      subject: { type: 'transactions', id: 't-1' },
      currency: null,
      expected: 0,
      actual: 5,
    },
  ],
}

describe('Reconciliation', () => {
  it('[FE_6_7] says clearly when the ledger is consistent', async () => {
    renderWithQueries(<Reconciliation getReconciliation={() => Promise.resolve(consistent)} />)

    expect(await screen.findByRole('status')).toHaveTextContent(
      'The ledger is consistent: every transaction balances and every balance matches its entries.',
    )
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('[FE_6_7] lists every discrepancy with its subject, currency, and amounts', async () => {
    renderWithQueries(<Reconciliation getReconciliation={() => Promise.resolve(inconsistent)} />)

    expect(await screen.findByRole('alert')).toHaveTextContent('The ledger has 2 discrepancies.')
    expect(rowsOf(screen.getByRole('table', { name: 'Discrepancies' }))).toEqual([
      ['Balance mismatch', 'Account a-1', 'ACME', '70', '75'],
      ['Unbalanced transaction', 'Transaction t-1', '—', '0', '5'],
    ])
  })

  it('[FE_6_7] runs the reconciliation again on demand', async () => {
    const user = userEvent.setup()
    const getReconciliation = vi
      .fn<() => Promise<Result>>()
      .mockResolvedValueOnce(inconsistent)
      .mockResolvedValueOnce(consistent)
    renderWithQueries(<Reconciliation getReconciliation={getReconciliation} />)
    await screen.findByRole('table', { name: 'Discrepancies' })

    await user.click(screen.getByRole('button', { name: 'Run again' }))

    expect(await screen.findByRole('status')).toHaveTextContent('The ledger is consistent')
    expect(getReconciliation).toHaveBeenCalledTimes(2)
  })

  it('[FE_6_7] says when the reconciliation cannot run', async () => {
    renderWithQueries(<Reconciliation getReconciliation={() => Promise.reject(new NetworkError())} />)

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not run the reconciliation')
  })
})
