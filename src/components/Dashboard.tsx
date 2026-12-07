import { useQuery } from '@tanstack/react-query'
import type { Activity } from '../api/types.ts'
import { usePartnerKeys } from '../queries/partnerScope.tsx'
import { describeError } from './describeError.ts'
import { Stats } from './Stats.tsx'
import { TableScroll } from './TableScroll.tsx'
import { formatDate, formatPoints, KIND_LABELS } from './transactionFormat.ts'

type Props = {
  getActivity: () => Promise<Activity>
  onSelect: (memberId: string) => void
}

/**
 * The partner's overview, from the API's activity summary (its D50): the
 * number of members, the net points of each program, and the latest
 * transactions, each leading to its member.
 */
export function Dashboard({ getActivity, onSelect }: Props) {
  const keys = usePartnerKeys()
  const activity = useQuery({ queryKey: keys.members.activity, queryFn: () => getActivity() })

  return (
    <section aria-labelledby="overview-heading">
      <h2 id="overview-heading">Overview</h2>
      {activity.error ? (
        <p role="alert">Could not load the overview: {describeError(activity.error)}.</p>
      ) : !activity.data ? (
        <p>Loading overview…</p>
      ) : (
        <ActivitySummary activity={activity.data} onSelect={onSelect} />
      )}
    </section>
  )
}

function ActivitySummary({
  activity,
  onSelect,
}: {
  activity: Activity
  onSelect: (memberId: string) => void
}) {
  const { memberCount, programs, latestTransactions } = activity

  return (
    <>
      <Stats label="Totals" items={[{ label: 'Members', value: memberCount }]} />
      {programs.length > 0 && (
        <TableScroll label="Points per program">
          <table aria-label="Points per program">
            <thead>
              <tr>
                <th scope="col">Program</th>
                <th scope="col">Earned</th>
                <th scope="col">Redeemed</th>
                <th scope="col">Outstanding</th>
              </tr>
            </thead>
            <tbody>
              {programs.map((program) => (
                <tr key={program.currency}>
                  <td>
                    {program.name} ({program.currency})
                  </td>
                  <td>{program.earned}</td>
                  <td>{program.redeemed}</td>
                  <td>{program.outstanding}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      )}
      {latestTransactions.length === 0 ? (
        <p className="empty-state">No transactions yet.</p>
      ) : (
        <TableScroll label="Latest transactions">
          <table aria-label="Latest transactions">
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Kind</th>
                <th scope="col">Points</th>
                <th scope="col">Member</th>
              </tr>
            </thead>
            <tbody>
              {latestTransactions.map((transaction) => (
                <tr key={transaction.id}>
                  <td>{formatDate(transaction.insertedAt)}</td>
                  <td>{KIND_LABELS[transaction.kind]}</td>
                  <td>{formatPoints(transaction.points)}</td>
                  <td>
                    {transaction.memberId && (
                      <button
                        type="button"
                        onClick={() => transaction.memberId && onSelect(transaction.memberId)}
                      >
                        View member
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      )}
    </>
  )
}
