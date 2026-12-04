import { useEffect, useState } from 'react'
import type { Collection, Member, Page } from '../api/types.ts'
import { formatBalances } from './balances.ts'
import { describeError } from './describeError.ts'
import { Pagination } from './Pagination.tsx'

type Props = {
  listMembers: (page?: Page) => Promise<Collection<Member>>
  /** The page to show; undefined is the API's first page. Kept by the parent. */
  page: Page | undefined
  onPageChange: (page: Page) => void
  onSelect: (memberId: string) => void
  /** Changing it reloads the current page, for example after a member is created. */
  reloadKey?: number
}

type State =
  | { kind: 'loading' }
  | { kind: 'loaded'; members: Collection<Member> }
  | { kind: 'failed'; reason: string }

const points = (member: Member) => formatBalances(member.wallets.flatMap((wallet) => wallet.accounts))

/** The members, a page at a time, with navigation from the API's pagination links. */
export function MemberList({ listMembers, page, onPageChange, onSelect, reloadKey = 0 }: Props) {
  const [state, setState] = useState<State>({ kind: 'loading' })

  // biome-ignore lint/correctness/useExhaustiveDependencies: reloadKey only triggers a reload
  useEffect(() => {
    let active = true
    setState({ kind: 'loading' })
    listMembers(page).then(
      (members) => active && setState({ kind: 'loaded', members }),
      (error: unknown) => active && setState({ kind: 'failed', reason: describeError(error) }),
    )
    return () => {
      active = false
    }
  }, [listMembers, page, reloadKey])

  return (
    <section aria-labelledby="members-heading">
      <h2 id="members-heading">Members</h2>
      {state.kind === 'loading' && <p>Loading members…</p>}
      {state.kind === 'failed' && <p role="alert">Could not load members: {state.reason}.</p>}
      {state.kind === 'loaded' && (
        <MembersPage members={state.members} onPage={onPageChange} onSelect={onSelect} />
      )}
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
  if (items.length === 0 && total === 0) return <p>No members yet.</p>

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
      <table>
        <thead>
          <tr>
            <th scope="col">Name</th>
            <th scope="col">Email</th>
            <th scope="col">Points</th>
          </tr>
        </thead>
        <tbody>
          {items.map((member) => (
            <tr key={member.id}>
              <td>
                <button type="button" onClick={() => onSelect(member.id)}>
                  {member.name}
                </button>
              </td>
              <td>{member.email}</td>
              <td>{points(member)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {pagination('bottom')}
    </>
  )
}
