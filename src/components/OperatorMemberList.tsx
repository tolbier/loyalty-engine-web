import { useQuery } from '@tanstack/react-query'
import type { Collection, MemberFilter, OperatorMember, Page } from '../api/types.ts'
import { queryKeys } from '../queries/keys.ts'
import { formatBalances } from './balances.ts'
import { describeError } from './describeError.ts'
import { Pagination } from './Pagination.tsx'
import { TableScroll } from './TableScroll.tsx'

type Props = {
  listAllMembers: (page?: Page, filter?: MemberFilter) => Promise<Collection<OperatorMember>>
  /** The page to show; undefined is the API's first page. Kept by the parent. */
  page: Page | undefined
  /** The members' email text and partner, each absent for every member. Kept by the parent. */
  filter: MemberFilter
  onPageChange: (page: Page) => void
  onSelect: (memberId: string) => void
  /** Opens a partner's details. */
  onPartner: (partnerId: string) => void
}

/** The points of a member in every program. */
export const memberBalances = (member: OperatorMember) =>
  formatBalances(member.wallets.flatMap((wallet) => wallet.accounts))

/** What an empty list says, for the filters that emptied it. */
const emptyMessage = ({ email, partnerId }: MemberFilter) =>
  partnerId
    ? 'No members match these filters.'
    : email
      ? `No member’s email contains “${email}”.`
      : 'No members yet.'

/**
 * Every member, a page at a time, with their partners and balances in every
 * program (API D49), or those whose email contains a text (API D54) or who
 * are enrolled with a partner (API step 7.25), which `MemberFilters` chooses;
 * each member and each of their partners open their details.
 */
export function OperatorMemberList({
  listAllMembers,
  page,
  filter,
  onPageChange,
  onSelect,
  onPartner,
}: Props) {
  const members = useQuery({
    queryKey: queryKeys.operator.members(page, filter),
    queryFn: () => listAllMembers(page, filter),
  })

  return (
    <section aria-labelledby="operator-members-heading">
      <h2 id="operator-members-heading">Members</h2>
      {members.isPending && <p>Loading members…</p>}
      {members.isError && <p role="alert">Could not load members: {describeError(members.error)}.</p>}
      {members.isSuccess && members.data.total === 0 && <p className="empty-state">{emptyMessage(filter)}</p>}
      {members.isSuccess && members.data.total > 0 && (
        <>
          <Pagination
            label="Members pages"
            pages={members.data.pages}
            total={members.data.total}
            noun={['member', 'members']}
            onPage={onPageChange}
          />
          <TableScroll label="Members">
            <table aria-label="Members">
              <thead>
                <tr>
                  <th scope="col">Email</th>
                  <th scope="col">Partners</th>
                  <th scope="col" className="num">
                    Points
                  </th>
                </tr>
              </thead>
              <tbody>
                {members.data.items.map((member) => (
                  <tr key={member.id}>
                    <td>
                      <button type="button" className="link-button" onClick={() => onSelect(member.id)}>
                        {member.email}
                      </button>
                    </td>
                    <td>
                      {member.enrolments.map((enrolment, index) => (
                        <span key={enrolment.partnerId}>
                          {index > 0 && ', '}
                          <button
                            type="button"
                            className="link-button"
                            onClick={() => onPartner(enrolment.partnerId)}
                          >
                            {enrolment.partnerName ?? enrolment.partnerId}
                          </button>
                        </span>
                      ))}
                    </td>
                    <td className="num">{memberBalances(member)}</td>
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
