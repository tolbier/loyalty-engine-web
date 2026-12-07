import { useQuery } from '@tanstack/react-query'
import { ApiError } from '../api/errors.ts'
import type { OperatorPartner } from '../api/types.ts'
import { queryKeys } from '../queries/keys.ts'
import { describeError } from './describeError.ts'
import { TableScroll } from './TableScroll.tsx'

type Props = {
  partnerId: string
  getAnyPartner: (id: string) => Promise<OperatorPartner>
  onBack: () => void
  /** Opens the Partner section for this partner (API D52). */
  onManage: (partnerId: string) => void
  /** Opens the audit log of this partner (API D57). */
  onAuditLog: (partnerId: string) => void
}

/**
 * One partner, its programs, and its number of members, for the operator (API
 * D49), who can manage it as its staff would (API D52) and read its audit
 * log (API D57).
 */
export function OperatorPartnerDetails({ partnerId, getAnyPartner, onBack, onManage, onAuditLog }: Props) {
  const partner = useQuery({
    queryKey: queryKeys.operator.partner(partnerId),
    queryFn: () => getAnyPartner(partnerId),
  })
  const notFound = partner.error instanceof ApiError && partner.error.status === 404

  return (
    <section>
      <button type="button" onClick={onBack}>
        Back to partners
      </button>
      {partner.isPending && <p>Loading partner…</p>}
      {notFound && <p role="alert">Partner not found.</p>}
      {partner.isError && !notFound && (
        <p role="alert">Could not load the partner: {describeError(partner.error)}.</p>
      )}
      {partner.isSuccess && (
        <>
          <h2>{partner.data.name}</h2>
          <button type="button" onClick={() => onManage(partner.data.id)}>
            Manage as {partner.data.name}
          </button>{' '}
          <button type="button" onClick={() => onAuditLog(partner.data.id)}>
            Audit log
          </button>
          <p>
            {partner.data.memberCount} {partner.data.memberCount === 1 ? 'member' : 'members'}
          </p>
          {partner.data.programs.length === 0 ? (
            <p className="empty-state">No programs yet.</p>
          ) : (
            <TableScroll label="Programs">
              <table aria-label="Programs">
                <thead>
                  <tr>
                    <th scope="col">Program</th>
                    <th scope="col">Currency</th>
                  </tr>
                </thead>
                <tbody>
                  {partner.data.programs.map((program) => (
                    <tr key={program.id}>
                      <td>{program.name}</td>
                      <td>{program.currency}</td>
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
