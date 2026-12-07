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

/** The partner's activity, from the API's activity summary (its D50), shared by its views. */
function useActivity(getActivity: () => Promise<Activity>) {
  const keys = usePartnerKeys()
  return useQuery({ queryKey: keys.members.activity, queryFn: () => getActivity() })
}

type OverviewProps = Pick<Props, 'getActivity'> & {
  /** Whether to title the figures *Overview*; a partner's details need no title. */
  titled?: boolean
  /** Opens the partner's members, from a *View members* button on its *Members* card. */
  onViewMembers?: () => void
}

/**
 * The partner's figures: the number of members, which can open them, and a
 * card per program with its points earned, redeemed, and outstanding (D25).
 */
export function Overview({ getActivity, titled = true, onViewMembers }: OverviewProps) {
  const activity = useActivity(getActivity)

  return (
    <section aria-label="Overview">
      {titled && <h2>Overview</h2>}
      {activity.error ? (
        <p role="alert">Could not load the overview: {describeError(activity.error)}.</p>
      ) : !activity.data ? (
        <p>Loading overview…</p>
      ) : (
        <ProgramFigures activity={activity.data} onViewMembers={onViewMembers} />
      )}
    </section>
  )
}

function ProgramFigures({
  activity: { memberCount, programs },
  onViewMembers,
}: { activity: Activity } & Pick<OverviewProps, 'onViewMembers'>) {
  const viewMembers = onViewMembers && (
    <button type="button" onClick={onViewMembers}>
      View members
    </button>
  )
  return (
    <>
      <Stats label="Totals" items={[{ label: 'Members', value: memberCount, action: viewMembers }]} />
      {programs.map((program) => {
        const name = `${program.name} (${program.currency})`
        return (
          <div key={program.currency} className="program-card">
            <h3>{name}</h3>
            <Stats
              label={name}
              items={[
                { label: 'Earned', value: program.earned },
                { label: 'Redeemed', value: program.redeemed },
                { label: 'Outstanding', value: program.outstanding },
              ]}
            />
          </div>
        )
      })}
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
