import { useQuery } from '@tanstack/react-query'
import type { PlatformSummary as Summary } from '../api/types.ts'
import { queryKeys } from '../queries/keys.ts'
import { describeError } from './describeError.ts'
import { formatNumber } from './numbers.ts'
import { PageLayout } from './PageLayout.tsx'
import { Stats } from './Stats.tsx'
import { TableScroll } from './TableScroll.tsx'

type Props = {
  getPlatformSummary: () => Promise<Summary>
  onPartner: (partnerId: string) => void
}

/**
 * The platform's summary for the operator (API D53): the number of partners
 * and members, and the net points of every program, with its partner, which
 * opens the partner's details: the Operator section's home page (D25).
 */
export function PlatformSummary({ getPlatformSummary, onPartner }: Props) {
  const summary = useQuery({ queryKey: queryKeys.operator.summary, queryFn: () => getPlatformSummary() })

  return (
    <section aria-label="Platform">
      {summary.isPending && <p>Loading summary…</p>}
      {summary.isError && <p role="alert">Could not load the summary: {describeError(summary.error)}.</p>}
      {summary.isSuccess && (
        <PageLayout
          side={
            <Stats
              label="Totals"
              items={[
                { label: 'Partners', value: summary.data.partnerCount },
                { label: 'Members', value: summary.data.memberCount },
              ]}
            />
          }
        >
          <h2>Programs</h2>
          {summary.data.programs.length === 0 ? (
            <p className="empty-state">No programs yet.</p>
          ) : (
            <TableScroll label="Programs">
              <table aria-label="Programs">
                <thead>
                  <tr>
                    <th scope="col">Partner</th>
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
                  {summary.data.programs.map((program) => (
                    <tr key={`${program.partnerId}-${program.currency}`}>
                      <td>
                        <button
                          type="button"
                          className="link-button"
                          onClick={() => onPartner(program.partnerId)}
                        >
                          {program.partnerName}
                        </button>
                      </td>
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
        </PageLayout>
      )}
    </section>
  )
}
