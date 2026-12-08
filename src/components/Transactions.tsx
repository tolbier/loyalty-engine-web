import { useQuery } from '@tanstack/react-query'
import type { Collection, Page, PartnerTransaction } from '../api/types.ts'
import { usePartnerKeys } from '../queries/partnerScope.tsx'
import { describeError } from './describeError.ts'
import { Pagination } from './Pagination.tsx'
import { TableScroll } from './TableScroll.tsx'
import { formatDate, formatPoints, KIND_LABELS } from './transactionFormat.ts'

type Props = {
  listTransactions: (page?: Page) => Promise<Collection<PartnerTransaction>>
  /** The page to show; undefined is the API's first page. Kept by the parent. */
  page: Page | undefined
  onPageChange: (page: Page) => void
  onSelect: (memberId: string) => void
}

/**
 * Every transaction of the partner, newest first, a page at a time, each
 * naming its member by customer reference, which opens them, and name.
 */
export function Transactions({ listTransactions, page, onPageChange, onSelect }: Props) {
  const keys = usePartnerKeys()
  const transactions = useQuery({
    queryKey: keys.members.partnerTransactions(page),
    queryFn: () => listTransactions(page),
  })

  return (
    <section aria-labelledby="transactions-heading">
      <h2 id="transactions-heading">Transactions</h2>
      {transactions.isPending && <p>Loading transactions…</p>}
      {transactions.isError && (
        <p role="alert">Could not load transactions: {describeError(transactions.error)}.</p>
      )}
      {transactions.isSuccess && (
        <TransactionsPage transactions={transactions.data} onPage={onPageChange} onSelect={onSelect} />
      )}
    </section>
  )
}

function TransactionsPage({
  transactions: { items, total, pages },
  onPage,
  onSelect,
}: {
  transactions: Collection<PartnerTransaction>
  onPage: (page: Page) => void
  onSelect: (memberId: string) => void
}) {
  if (items.length === 0 && total === 0) return <p className="empty-state">No transactions yet.</p>

  const pagination = (position: 'top' | 'bottom') => (
    <Pagination
      label={`Transactions pages, ${position}`}
      pages={pages}
      total={total}
      noun={['transaction', 'transactions']}
      onPage={onPage}
    />
  )

  return (
    <>
      {pagination('top')}
      <TableScroll label="Transactions">
        <table aria-label="Transactions">
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Kind</th>
              <th scope="col" className="num">
                Points
              </th>
              <th scope="col">Member</th>
            </tr>
          </thead>
          <tbody>
            {items.map(({ id, insertedAt, kind, points, member }) => (
              <tr key={id}>
                <td>{formatDate(insertedAt)}</td>
                <td>{KIND_LABELS[kind]}</td>
                <td className="num">{formatPoints(points)}</td>
                <td>
                  {member && (
                    <>
                      <button
                        type="button"
                        className="link-button"
                        aria-label={`View member ${member.customerReference}`}
                        onClick={() => onSelect(member.id)}
                      >
                        {member.customerReference}
                      </button>{' '}
                      <span className="muted">{member.name}</span>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableScroll>
      {(pages.prev || pages.next) && pagination('bottom')}
    </>
  )
}
