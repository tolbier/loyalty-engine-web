import { useQuery } from '@tanstack/react-query'
import type { PlatformSummary as Summary } from '../api/types.ts'
import { queryKeys } from '../queries/keys.ts'
import { describeError } from './describeError.ts'
import { Stats } from './Stats.tsx'
import { TableScroll } from './TableScroll.tsx'

type Props = {
  getPlatformSummary: () => Promise<Summary>
}

/**
 * The platform's summary for the operator (API D53): the number of partners
 * and members, and the net points of every program, with its partner.
 */
export function PlatformSummary({ getPlatformSummary }: Props) {
  const summary = useQuery({ queryKey: queryKeys.operator.summary, queryFn: () => getPlatformSummary() })

  return (
    <section aria-labelledby="platform-heading">
      <h2 id="platform-heading">Platform</h2>
      {summary.isPending && <p>Loading summary…</p>}
      {summary.isError && <p role="alert">Could not load the summary: {describeError(summary.error)}.</p>}
      {summary.isSuccess && (
        <>
          <Stats
            label="Totals"
            items={[
              { label: 'Partners', value: summary.data.partnerCount },
              { label: 'Members', value: summary.data.memberCount },
            ]}
          />
          {summary.data.programs.length === 0 ? (
            <p className="empty-state">No programs yet.</p>
          ) : (
            <TableScroll label="Points per program">
              <table aria-label="Points per program">
                <thead>
                  <tr>
                    <th scope="col">Partner</th>
                    <th scope="col">Program</th>
                    <th scope="col">Earned</th>
                    <th scope="col">Redeemed</th>
                    <th scope="col">Outstanding</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.data.programs.map((program) => (
                    <tr key={`${program.partnerId}-${program.currency}`}>
                      <td>{program.partnerName}</td>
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
        </>
      )}
    </section>
  )
}
