import { useQuery } from '@tanstack/react-query'
import type { Collection, Member, Page } from '../api/types.ts'
import { usePartnerKeys } from '../queries/partnerScope.tsx'
import { formatBalances } from './balances.ts'
import { describeError } from './describeError.ts'
import { Pagination } from './Pagination.tsx'
import { TableScroll } from './TableScroll.tsx'

type Props = {
  listMembers: (page?: Page) => Promise<Collection<Member>>
  /** The page to show; undefined is the API's first page. Kept by the parent. */
  page: Page | undefined
  onPageChange: (page: Page) => void
  onSelect: (memberId: string) => void
}

const points = (member: Member) => formatBalances(member.wallets.flatMap((wallet) => wallet.accounts))

/** The members, a page at a time, with navigation from the API's pagination links. */
export function MemberList({ listMembers, page, onPageChange, onSelect }: Props) {
  const keys = usePartnerKeys()
  const members = useQuery({ queryKey: keys.members.page(page), queryFn: () => listMembers(page) })

  return (
    <section aria-labelledby="members-heading">
      <h2 id="members-heading">Members</h2>
      {members.isPending && <p>Loading members…</p>}
      {members.isError && <p role="alert">Could not load members: {describeError(members.error)}.</p>}
      {members.isSuccess && <MembersPage members={members.data} onPage={onPageChange} onSelect={onSelect} />}
    </section>
  )
}

function MembersPage({
  members: { items, total, pages },
  onPage,
  onSelect,
}: {
  members: Collection<Member>
  onPage: (page: Page) => void
  onSelect: (memberId: string) => void
}) {
  if (items.length === 0 && total === 0) return <p className="empty-state">No members yet.</p>

  // A page past the last one, for example after members are removed: its page
  // number would be misleading, so offer the first page instead.
  if (items.length === 0) {
    const first = pages.first
    return (
      <p>
        This page has no members.{' '}
        {first && (
          <button type="button" onClick={() => onPage(first)}>
            Go to the first page
          </button>
        )}
      </p>
    )
  }

  // Also above the table, so Next stays in the same place whatever the page's length.
  const pagination = (position: 'top' | 'bottom') => (
    <Pagination
      label={`Members pages, ${position}`}
      pages={pages}
      total={total}
      noun={['member', 'members']}
      onPage={onPage}
    />
  )

  return (
    <>
      {pagination('top')}
      <TableScroll label="Members">
        <table aria-label="Members">
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Email</th>
              <th scope="col" className="num">
                Points
              </th>
            </tr>
          </thead>
          <tbody>
            {items.map((member) => (
              <tr key={member.id}>
                <td>
                  <button type="button" className="link-button" onClick={() => onSelect(member.id)}>
                    {member.name}
                  </button>
                </td>
                <td>{member.email}</td>
                <td className="num">{points(member)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableScroll>
      {(pages.prev || pages.next) && pagination('bottom')}
    </>
  )
}
