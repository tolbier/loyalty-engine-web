import { useQuery } from '@tanstack/react-query'
import { ApiError } from '../api/errors.ts'
import type { Collection, Member, Page, Wallet } from '../api/types.ts'
import { queryKeys } from '../queries/keys.ts'
import { describeError } from './describeError.ts'
import { WalletList } from './WalletList.tsx'

type Props = {
  memberId: string
  getMember: (id: string) => Promise<Member>
  listMemberWallets: (memberId: string, page?: Page) => Promise<Collection<Wallet>>
  onBack: () => void
}

/**
 * One member, from GET /api/v1/members/:id, and their wallets, from their own
 * endpoint once the member is found.
 */
export function MemberDetails({ memberId, getMember, listMemberWallets, onBack }: Props) {
  const member = useQuery({ queryKey: queryKeys.members.one(memberId), queryFn: () => getMember(memberId) })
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
          <h2>{member.data.name}</h2>
          <p>{member.data.email}</p>
          <WalletList memberId={memberId} listMemberWallets={listMemberWallets} />
        </>
      )}
    </section>
  )
}
