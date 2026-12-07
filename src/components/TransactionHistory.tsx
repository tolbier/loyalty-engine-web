import { useMutation, useQuery } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { ApiError } from '../api/errors.ts'
import {
  type Collection,
  type Page,
  REVERSAL_REASONS,
  type Reversal,
  type ReversalReason,
  type Transaction,
} from '../api/types.ts'
import { usePartnerKeys } from '../queries/partnerScope.tsx'
import { useIntentKey } from '../queries/useIntentKey.ts'
import { describeError } from './describeError.ts'
import { Pagination } from './Pagination.tsx'
import { TableScroll } from './TableScroll.tsx'
import { formatDate, formatPoints, KIND_LABELS } from './transactionFormat.ts'

type Reverse = (transactionId: string, reversal: Reversal, idempotencyKey: string) => Promise<Transaction>

type Props = {
  walletId: string
  listWalletTransactions: (walletId: string, page?: Page) => Promise<Collection<Transaction>>
  reverseTransaction: Reverse
  onReversed: (reversal: Transaction) => void
}

const REASON_LABELS: Record<ReversalReason, string> = {
  refund: 'Refund',
  reward_not_delivered: 'Reward not delivered',
  correction: 'Correction',
  fraud: 'Fraud',
  other: 'Other',
}

const reasonLabel = (reason: string | null) =>
  reason === null ? '' : (REASON_LABELS[reason as ReversalReason] ?? reason)

/**
 * A wallet's transactions, newest first, a page at a time, from
 * GET /api/v1/wallets/:id/transactions; an earn or a redemption can be
 * reversed from its row.
 */
export function TransactionHistory({
  walletId,
  listWalletTransactions,
  reverseTransaction,
  onReversed,
}: Props) {
  const [page, setPage] = useState<Page | undefined>(undefined)
  const [reversing, setReversing] = useState<string | null>(null)
  const [reversed, setReversed] = useState<string | null>(null)
  const keys = usePartnerKeys()
  const history = useQuery({
    queryKey: keys.members.transactions(walletId, page),
    queryFn: () => listWalletTransactions(walletId, page),
  })

  if (history.isPending) return <p>Loading transactions…</p>
  if (history.isError) {
    return <p role="alert">Could not load the transactions: {describeError(history.error)}.</p>
  }

  const { items, total, pages } = history.data
  // Reversals on this page; one on another page shows up as an error when reversing.
  const reversedIds = new Set(items.flatMap((t) => (t.reverses ? [t.reverses] : [])))

  return (
    <section aria-labelledby={`history-${walletId}`}>
      <h3 id={`history-${walletId}`}>Transactions</h3>
      {reversed && <p role="status">Transaction {reversed} was reversed.</p>}
      {items.length === 0 ? (
        <p className="empty-state">No transactions yet.</p>
      ) : (
        <TableScroll label="Transactions">
          <table>
            <caption>Transactions</caption>
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Type</th>
                <th scope="col" className="num">
                  Points
                </th>
                <th scope="col">Reference</th>
                <th scope="col">Reason</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {items.map((t) => (
                <tr key={t.id}>
                  <td>{formatDate(t.insertedAt)}</td>
                  <td>{KIND_LABELS[t.kind]}</td>
                  <td className="num">{formatPoints(t.points)}</td>
                  <td>{t.externalReference ?? ''}</td>
                  <td>{reasonLabel(t.reason)}</td>
                  <td>
                    {t.kind !== 'reversal' &&
                      (reversedIds.has(t.id) ? (
                        'Reversed'
                      ) : (
                        <button
                          type="button"
                          aria-label={`Reverse transaction ${t.id}`}
                          onClick={() => {
                            setReversed(null)
                            setReversing(t.id)
                          }}
                        >
                          Reverse
                        </button>
                      ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      )}
      {reversing && (
        <ReversalForm
          key={reversing}
          transactionId={reversing}
          reverseTransaction={reverseTransaction}
          onCancel={() => setReversing(null)}
          onReversed={(reversal) => {
            setReversing(null)
            setReversed(reversal.reverses)
            onReversed(reversal)
          }}
        />
      )}
      <Pagination
        label="Transactions pages"
        pages={pages}
        total={total}
        noun={['transaction', 'transactions']}
        onPage={setPage}
      />
    </section>
  )
}

const REVERSAL_ERRORS: Record<string, string> = {
  insufficient_balance: 'The member already spent these points, so they cannot be taken back.',
  already_reversed: 'This transaction is already reversed.',
  not_reversible: 'A reversal cannot be reversed.',
}

function reversalErrorFrom(error: unknown): string {
  if (error instanceof ApiError) {
    const known = error.errors.map((e) => REVERSAL_ERRORS[e.code]).find(Boolean)
    if (known) return known
  }
  return `Could not reverse the transaction: ${describeError(error)}.`
}

type ReversalFormProps = {
  transactionId: string
  reverseTransaction: Reverse
  onCancel: () => void
  onReversed: (reversal: Transaction) => void
}

/** Asks for the reason of a reversal; its retries share one idempotency key (D17). */
function ReversalForm({ transactionId, reverseTransaction, onCancel, onReversed }: ReversalFormProps) {
  const [reason, setReason] = useState<ReversalReason | ''>('')
  const [externalReference, setExternalReference] = useState('')
  const [reasonError, setReasonError] = useState<string | null>(null)
  const intent = useIntentKey()
  const reversal = useMutation({
    mutationFn: (request: Reversal) => reverseTransaction(transactionId, request, intent.key),
    onSuccess: onReversed,
  })
  const pending = reversal.isPending

  // Another reason or reference is another intent, so it gets another key.
  function change(update: () => void) {
    update()
    intent.renew()
    reversal.reset()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    if (!reason) {
      setReasonError('Choose a reason.')
      return
    }
    setReasonError(null)
    const reference = externalReference.trim()
    reversal.mutate({ reason, ...(reference && { externalReference: reference }) })
  }

  return (
    <form onSubmit={submit} noValidate aria-label={`Reverse transaction ${transactionId}`}>
      <p>
        <label htmlFor="reversal-reason">Reason</label>{' '}
        <select
          id="reversal-reason"
          value={reason}
          onChange={(e) => change(() => setReason(e.target.value as ReversalReason))}
          aria-invalid={reasonError ? true : undefined}
          aria-describedby={reasonError ? 'reversal-reason-error' : undefined}
        >
          <option value="">Choose…</option>
          {REVERSAL_REASONS.map((code) => (
            <option key={code} value={code}>
              {REASON_LABELS[code]}
            </option>
          ))}
        </select>{' '}
        {reasonError && (
          <span className="field-error" id="reversal-reason-error">
            {reasonError}
          </span>
        )}
      </p>
      <p>
        <label htmlFor="reversal-reference">External reference (optional)</label>{' '}
        <input
          id="reversal-reference"
          type="text"
          value={externalReference}
          onChange={(e) => change(() => setExternalReference(e.target.value))}
        />
      </p>
      <button type="submit" className="button--danger" disabled={pending}>
        {pending ? 'Reversing…' : 'Confirm reversal'}
      </button>{' '}
      <button type="button" onClick={onCancel} disabled={pending}>
        Cancel
      </button>
      {reversal.isError && <p role="alert">{reversalErrorFrom(reversal.error)}</p>}
    </form>
  )
}
