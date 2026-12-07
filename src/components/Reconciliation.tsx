import { useQuery } from '@tanstack/react-query'
import type { Discrepancy, DiscrepancyKind, Reconciliation as Result } from '../api/types.ts'
import { queryKeys } from '../queries/keys.ts'
import { describeError } from './describeError.ts'
import { formatNumber } from './numbers.ts'
import { TableScroll } from './TableScroll.tsx'

type Props = {
  getReconciliation: () => Promise<Result>
}

const kindLabels: Record<DiscrepancyKind, string> = {
  unbalanced_transaction: 'Unbalanced transaction',
  balance_mismatch: 'Balance mismatch',
}

const subjectLabels: Record<Discrepancy['subject']['type'], string> = {
  transactions: 'Transaction',
  accounts: 'Account',
}

/**
 * The ledger's reconciliation for the operator (API D55): it runs when the
 * page opens and again on demand, and says whether the ledger is consistent
 * or lists every discrepancy.
 */
export function Reconciliation({ getReconciliation }: Props) {
  const result = useQuery({ queryKey: queryKeys.operator.reconciliation, queryFn: () => getReconciliation() })

  return (
    <section aria-labelledby="reconciliation-heading">
      <h2 id="reconciliation-heading">Reconciliation</h2>
      <button type="button" onClick={() => void result.refetch()} disabled={result.isFetching}>
        Run again
      </button>
      {result.isPending && <p>Running the reconciliation…</p>}
      {result.isError && <p role="alert">Could not run the reconciliation: {describeError(result.error)}.</p>}
      {result.isSuccess &&
        (result.data.reconciled ? (
          <p role="status">
            The ledger is consistent: every transaction balances and every balance matches its entries.
          </p>
        ) : (
          <Discrepancies discrepancies={result.data.discrepancies} />
        ))}
    </section>
  )
}

function Discrepancies({ discrepancies }: { discrepancies: Discrepancy[] }) {
  const count = discrepancies.length
  return (
    <>
      <p role="alert">
        The ledger has {count} {count === 1 ? 'discrepancy' : 'discrepancies'}.
      </p>
      <TableScroll label="Discrepancies">
        <table aria-label="Discrepancies">
          <thead>
            <tr>
              <th scope="col">Kind</th>
              <th scope="col">Subject</th>
              <th scope="col">Currency</th>
              <th scope="col" className="num">
                Expected
              </th>
              <th scope="col" className="num">
                Actual
              </th>
            </tr>
          </thead>
          <tbody>
            {discrepancies.map((discrepancy, index) => (
              // A discrepancy has no id of its own, and its subject's may be unknown.
              // biome-ignore lint/suspicious/noArrayIndexKey: the list is replaced as a whole
              <tr key={index}>
                <td>{kindLabels[discrepancy.kind]}</td>
                <td>
                  {subjectLabels[discrepancy.subject.type]} {discrepancy.subject.id ?? 'unknown'}
                </td>
                <td>{discrepancy.currency ?? '—'}</td>
                <td className="num">{formatNumber(discrepancy.expected)}</td>
                <td className="num">{formatNumber(discrepancy.actual)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableScroll>
    </>
  )
}
