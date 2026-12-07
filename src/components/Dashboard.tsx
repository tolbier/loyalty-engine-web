import { useQuery } from '@tanstack/react-query'
import type { Activity } from '../api/types.ts'
import { usePartnerKeys } from '../queries/partnerScope.tsx'
import { describeError } from './describeError.ts'
import { formatNumber } from './numbers.ts'
import { Stats } from './Stats.tsx'
import { TableScroll } from './TableScroll.tsx'
import { formatDate, formatPoints, KIND_LABELS } from './transactionFormat.ts'

type Props = {
  getActivity: () => Promise<Activity>
  onSelect: (memberId: string) => void
}

/** The partner's activity, from the API's activity summary (its D50), shared by its views. */
function useActivity(getActivity: () => Promise<Activity>) {
  const keys = usePartnerKeys()
  return useQuery({ queryKey: keys.members.activity, queryFn: () => getActivity() })
}

/**
 * The partner's overview and latest transactions together, as a partner's
 * details show them to the operator.
 */
export function Dashboard({ getActivity, onSelect }: Props) {
  return (
    <>
      <Overview getActivity={getActivity} />
      <LatestTransactions getActivity={getActivity} onSelect={onSelect} />
    </>
  )
}

/** The partner's figures: the number of members and the net points of each program. */
export function Overview({ getActivity }: Pick<Props, 'getActivity'>) {
  const activity = useActivity(getActivity)

  return (
    <section aria-labelledby="overview-heading">
      <h2 id="overview-heading">Overview</h2>
      {activity.error ? (
        <p role="alert">Could not load the overview: {describeError(activity.error)}.</p>
      ) : !activity.data ? (
        <p>Loading overview…</p>
      ) : (
        <ProgramFigures activity={activity.data} />
      )}
    </section>
  )
}

function ProgramFigures({ activity: { memberCount, programs } }: { activity: Activity }) {
  return (
    <>
      <Stats label="Totals" items={[{ label: 'Members', value: memberCount }]} />
      {programs.length > 0 && (
        <TableScroll label="Points per program">
          <table aria-label="Points per program">
            <thead>
              <tr>
                <th scope="col">Program</th>
                <th scope="col" className="num">
                  Earned
                </th>
                <th scope="col" className="num">
                  Redeemed
                </th>
                <th scope="col" className="num">
                  Outstanding
                </th>
              </tr>
            </thead>
            <tbody>
              {programs.map((program) => (
                <tr key={program.currency}>
                  <td>
                    {program.name} ({program.currency})
                  </td>
                  <td className="num">{formatNumber(program.earned)}</td>
                  <td className="num">{formatNumber(program.redeemed)}</td>
                  <td className="num">{formatNumber(program.outstanding)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      )}
    </>
  )
}

/**
 * The partner's latest transactions, each leading to its member; the overview
 * reports a failure to load them.
 */
export function LatestTransactions({ getActivity, onSelect }: Props) {
  const activity = useActivity(getActivity)
  if (!activity.data) return null
  const { latestTransactions } = activity.data

  return (
    <section aria-labelledby="latest-transactions-heading">
      <h2 id="latest-transactions-heading">Latest transactions</h2>
      {latestTransactions.length === 0 ? (
        <p className="empty-state">No transactions yet.</p>
      ) : (
        <TableScroll label="Latest transactions">
          <table aria-label="Latest transactions">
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
              {latestTransactions.map((transaction) => (
                <tr key={transaction.id}>
                  <td>{formatDate(transaction.insertedAt)}</td>
                  <td>{KIND_LABELS[transaction.kind]}</td>
                  <td className="num">{formatPoints(transaction.points)}</td>
                  <td>
                    {transaction.memberId && (
                      <button
                        type="button"
                        className="link-button"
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
    </section>
  )
}
