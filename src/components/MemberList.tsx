import { useEffect, useState } from 'react'
import type { Collection, Member, Page } from '../api/types.ts'
import { describeError } from './describeError.ts'

type Props = {
  listMembers: (page?: Page) => Promise<Collection<Member>>
}

type State =
  | { kind: 'loading' }
  | { kind: 'loaded'; members: Collection<Member> }
  | { kind: 'failed'; reason: string }

const points = (member: Member) => member.wallets.reduce((sum, wallet) => sum + wallet.balance, 0)

/** The members, a page at a time, with navigation from the API's pagination links. */
export function MemberList({ listMembers }: Props) {
  const [page, setPage] = useState<Page | undefined>(undefined)
  const [state, setState] = useState<State>({ kind: 'loading' })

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
  }, [listMembers, page])

  return (
    <section aria-labelledby="members-heading">
      <h2 id="members-heading">Members</h2>
      {state.kind === 'loading' && <p>Loading members…</p>}
      {state.kind === 'failed' && <p role="alert">Could not load members: {state.reason}.</p>}
      {state.kind === 'loaded' && <MembersPage members={state.members} onPage={setPage} />}
    </section>
  )
}

function MembersPage({
  members: { items, total, pages },
  onPage,
}: {
  members: Collection<Member>
  onPage: (page: Page) => void
}) {
  if (items.length === 0) return <p>No members yet.</p>

  const current = pages.prev ? pages.prev.number + 1 : 1

  return (
    <>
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
              <td>{member.name}</td>
              <td>{member.email}</td>
              <td>{points(member)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <nav aria-label="Members pages">
        <button type="button" disabled={!pages.prev} onClick={() => pages.prev && onPage(pages.prev)}>
          Previous
        </button>
        {pages.last && (
          <span>
            {' '}
            Page {current} of {pages.last.number} · {total} {total === 1 ? 'member' : 'members'}{' '}
          </span>
        )}
        <button type="button" disabled={!pages.next} onClick={() => pages.next && onPage(pages.next)}>
          Next
        </button>
      </nav>
    </>
  )
}
