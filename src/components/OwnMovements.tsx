import { useQuery } from '@tanstack/react-query'
import type { Collection, MemberMovement, Page } from '../api/types.ts'
import { queryKeys } from '../queries/keys.ts'
import { describeError } from './describeError.ts'
import { Pagination } from './Pagination.tsx'
import { TableScroll } from './TableScroll.tsx'
import { formatDate, formatPoints, KIND_LABELS } from './transactionFormat.ts'

type Props = {
  listOwnMovements: (page?: Page) => Promise<Collection<MemberMovement>>
  /** The page to show; undefined is the API's first page. Kept by the parent. */
  page: Page | undefined
  onPageChange: (page: Page) => void
}

/** The member's movements in every program, newest first, a page at a time. */
export function OwnMovements({ listOwnMovements, page, onPageChange }: Props) {
  const movements = useQuery({
    queryKey: queryKeys.wallet.movements(page),
    queryFn: () => listOwnMovements(page),
  })

  return (
    <section aria-labelledby="own-movements-heading">
      <h2 id="own-movements-heading">History</h2>
      {movements.isPending && <p>Loading history…</p>}
      {movements.isError && <p role="alert">Could not load history: {describeError(movements.error)}.</p>}
      {movements.isSuccess && <MovementsPage movements={movements.data} onPage={onPageChange} />}
    </section>
  )
}

function MovementsPage({
  movements: { items, total, pages },
  onPage,
}: {
  movements: Collection<MemberMovement>
  onPage: (page: Page) => void
}) {
  if (items.length === 0 && total === 0) return <p className="empty-state">No movements yet.</p>

  const pagination = (position: 'top' | 'bottom') => (
    <Pagination
      label={`History pages, ${position}`}
      pages={pages}
      total={total}
      noun={['movement', 'movements']}
      onPage={onPage}
    />
  )

  return (
    <>
      {pagination('top')}
      <TableScroll label="History">
        <table aria-label="History">
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Kind</th>
              <th scope="col" className="num">
                Points
              </th>
              <th scope="col">Program</th>
              <th scope="col">Reason</th>
            </tr>
          </thead>
          <tbody>
            {items.map(({ id, insertedAt, kind, amount, currency, programName, partnerName, reason }) => (
              <tr key={id}>
                <td>{formatDate(insertedAt)}</td>
                <td>{KIND_LABELS[kind]}</td>
                <td className="num">{formatPoints([{ amount, currency }])}</td>
                <td>
                  {programName} <span className="muted">{partnerName}</span>
                </td>
                <td className="muted">{reason}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableScroll>
      {(pages.prev || pages.next) && pagination('bottom')}
    </>
  )
}
