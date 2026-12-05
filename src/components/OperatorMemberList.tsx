import { useQuery } from '@tanstack/react-query'
import type { Collection, OperatorMember, Page } from '../api/types.ts'
import { queryKeys } from '../queries/keys.ts'
import { formatBalances } from './balances.ts'
import { describeError } from './describeError.ts'
import { Pagination } from './Pagination.tsx'

type Props = {
  listAllMembers: (page?: Page) => Promise<Collection<OperatorMember>>
  /** The page to show; undefined is the API's first page. Kept by the parent. */
  page: Page | undefined
  onPageChange: (page: Page) => void
  onSelect: (memberId: string) => void
}

/** The points of a member in every program. */
export const memberBalances = (member: OperatorMember) =>
  formatBalances(member.wallets.flatMap((wallet) => wallet.accounts))

/** Every member, a page at a time, with their partners and balances in every program (API D49). */
export function OperatorMemberList({ listAllMembers, page, onPageChange, onSelect }: Props) {
  const members = useQuery({
    queryKey: queryKeys.operator.members(page),
    queryFn: () => listAllMembers(page),
  })

  return (
    <section aria-labelledby="operator-members-heading">
      <h2 id="operator-members-heading">Members</h2>
      {members.isPending && <p>Loading members…</p>}
      {members.isError && <p role="alert">Could not load members: {describeError(members.error)}.</p>}
      {members.isSuccess && members.data.total === 0 && <p>No members yet.</p>}
      {members.isSuccess && members.data.total > 0 && (
        <>
          <Pagination
            label="Members pages"
            pages={members.data.pages}
            total={members.data.total}
            noun={['member', 'members']}
            onPage={onPageChange}
          />
          <table aria-label="Members">
            <thead>
              <tr>
                <th scope="col">Email</th>
                <th scope="col">Partners</th>
                <th scope="col">Points</th>
              </tr>
            </thead>
            <tbody>
              {members.data.items.map((member) => (
                <tr key={member.id}>
                  <td>
                    <button type="button" onClick={() => onSelect(member.id)}>
                      {member.email}
                    </button>
                  </td>
                  <td>{member.enrolments.map((e) => e.partnerName ?? e.partnerId).join(', ')}</td>
                  <td>{memberBalances(member)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  )
}
