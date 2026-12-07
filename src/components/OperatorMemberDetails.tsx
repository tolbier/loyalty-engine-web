import { useQuery } from '@tanstack/react-query'
import { ApiError } from '../api/errors.ts'
import type { OperatorMember } from '../api/types.ts'
import { queryKeys } from '../queries/keys.ts'
import { describeError } from './describeError.ts'
import { memberBalances } from './OperatorMemberList.tsx'
import { TableScroll } from './TableScroll.tsx'

type Props = {
  memberId: string
  getAnyMember: (id: string) => Promise<OperatorMember>
  onPartner: (partnerId: string) => void
  onBack: () => void
}

/** One member, their balances in every program, and every partner's enrolment of them (API D49). */
export function OperatorMemberDetails({ memberId, getAnyMember, onPartner, onBack }: Props) {
  const member = useQuery({
    queryKey: queryKeys.operator.member(memberId),
    queryFn: () => getAnyMember(memberId),
  })
  const notFound = member.error instanceof ApiError && member.error.status === 404

  return (
    <section>
      <button type="button" onClick={onBack}>
        Back to members
      </button>
      {member.isPending && <p>Loading member…</p>}
      {notFound && <p role="alert">Member not found.</p>}
      {member.isError && !notFound && (
        <p role="alert">Could not load the member: {describeError(member.error)}.</p>
      )}
      {member.isSuccess && (
        <>
          <h2>{member.data.email}</h2>
          <p>{memberBalances(member.data)}</p>
          <TableScroll label="Enrolments">
            <table aria-label="Enrolments">
              <thead>
                <tr>
                  <th scope="col">Partner</th>
                  <th scope="col">Customer reference</th>
                  <th scope="col">Name</th>
                </tr>
              </thead>
              <tbody>
                {member.data.enrolments.map((enrolment) => (
                  <tr key={enrolment.partnerId}>
                    <td>
                      <button
                        type="button"
                        className="link-button"
                        onClick={() => onPartner(enrolment.partnerId)}
                      >
                        {enrolment.partnerName ?? enrolment.partnerId}
                      </button>
                    </td>
                    <td>{enrolment.customerReference}</td>
                    <td>{enrolment.name}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
        </>
      )}
    </section>
  )
}
