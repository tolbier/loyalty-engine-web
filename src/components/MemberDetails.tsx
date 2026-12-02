import { useEffect, useState } from 'react'
import { ApiError } from '../api/errors.ts'
import type { Collection, Member, Page, Wallet } from '../api/types.ts'
import { describeError } from './describeError.ts'
import { WalletList } from './WalletList.tsx'

type Props = {
  memberId: string
  getMember: (id: string) => Promise<Member>
  listMemberWallets: (memberId: string, page?: Page) => Promise<Collection<Wallet>>
  onBack: () => void
}

type State =
  | { kind: 'loading' }
  | { kind: 'loaded'; member: Member }
  | { kind: 'not-found' }
  | { kind: 'failed'; reason: string }

/**
 * One member, from GET /api/members/:id, and their wallets, from their own
 * endpoint once the member is found.
 */
export function MemberDetails({ memberId, getMember, listMemberWallets, onBack }: Props) {
  const [state, setState] = useState<State>({ kind: 'loading' })

  useEffect(() => {
    let active = true
    setState({ kind: 'loading' })
    getMember(memberId).then(
      (member) => active && setState({ kind: 'loaded', member }),
      (error: unknown) => {
        if (!active) return
        if (error instanceof ApiError && error.status === 404) setState({ kind: 'not-found' })
        else setState({ kind: 'failed', reason: describeError(error) })
      },
    )
    return () => {
      active = false
    }
  }, [getMember, memberId])

  return (
    <section>
      <button type="button" onClick={onBack}>
        Back to members
      </button>
      {state.kind === 'loading' && <p>Loading member…</p>}
      {state.kind === 'not-found' && <p role="alert">Member not found.</p>}
      {state.kind === 'failed' && <p role="alert">Could not load the member: {state.reason}.</p>}
      {state.kind === 'loaded' && (
        <>
          <h2>{state.member.name}</h2>
          <p>{state.member.email}</p>
          <WalletList memberId={memberId} listMemberWallets={listMemberWallets} />
        </>
      )}
    </section>
  )
}
