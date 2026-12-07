import { useQuery } from '@tanstack/react-query'
import { type FormEvent, useEffect, useState } from 'react'
import type { Collection, OperatorMember, Page } from '../api/types.ts'
import { queryKeys } from '../queries/keys.ts'
import { formatBalances } from './balances.ts'
import { describeError } from './describeError.ts'
import { Pagination } from './Pagination.tsx'
import { TableScroll } from './TableScroll.tsx'

type Props = {
  listAllMembers: (page?: Page, email?: string) => Promise<Collection<OperatorMember>>
  /** The page to show; undefined is the API's first page. Kept by the parent. */
  page: Page | undefined
  /** The text the members' emails contain, or undefined for every member. Kept by the parent. */
  email: string | undefined
  onPageChange: (page: Page) => void
  /** Searches by an email, trimmed; an empty one shows every member. */
  onSearch: (email: string) => void
  onSelect: (memberId: string) => void
}

/** The points of a member in every program. */
export const memberBalances = (member: OperatorMember) =>
  formatBalances(member.wallets.flatMap((wallet) => wallet.accounts))

/**
 * Every member, a page at a time, with their partners and balances in every
 * program (API D49), or those whose email contains a text (API D54).
 */
export function OperatorMemberList({ listAllMembers, page, email, onPageChange, onSearch, onSelect }: Props) {
  const members = useQuery({
    queryKey: queryKeys.operator.members(page, email),
    queryFn: () => listAllMembers(page, email),
  })

  return (
    <section aria-labelledby="operator-members-heading">
      <h2 id="operator-members-heading">Members</h2>
      <EmailSearch email={email} onSearch={onSearch} />
      {members.isPending && <p>Loading members…</p>}
      {members.isError && <p role="alert">Could not load members: {describeError(members.error)}.</p>}
      {members.isSuccess && members.data.total === 0 && (
        <p className="empty-state">{email ? `No member’s email contains “${email}”.` : 'No members yet.'}</p>
      )}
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
                    <td>{member.enrolments.map((e) => e.partnerName ?? e.partnerId).join(', ')}</td>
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

/** The search box, which follows the email of the URL, as going back changes it. */
function EmailSearch({ email, onSearch }: { email: string | undefined; onSearch: (email: string) => void }) {
  const [text, setText] = useState(email ?? '')
  useEffect(() => setText(email ?? ''), [email])

  const submit = (event: FormEvent) => {
    event.preventDefault()
    onSearch(text.trim())
  }

  return (
    <search aria-label="Search members">
      <form onSubmit={submit}>
        <label>
          Email <input type="search" value={text} onChange={(event) => setText(event.target.value)} />
        </label>{' '}
        <button type="submit">Search</button>
      </form>
    </search>
  )
}
