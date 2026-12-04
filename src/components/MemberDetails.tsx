import { useQuery } from '@tanstack/react-query'
import { ApiError } from '../api/errors.ts'
import type { Collection, Member, Movement, Page, Reversal, Transaction, Wallet } from '../api/types.ts'
import { queryKeys } from '../queries/keys.ts'
import { describeError } from './describeError.ts'
import { TransactionForm } from './TransactionForm.tsx'
import { TransactionHistory } from './TransactionHistory.tsx'
import { WalletList } from './WalletList.tsx'

type Props = {
  memberId: string
  getMember: (id: string) => Promise<Member>
  listMemberWallets: (memberId: string, page?: Page) => Promise<Collection<Wallet>>
  earnPoints: Move
  redeemPoints: Move
  listWalletTransactions: (walletId: string, page?: Page) => Promise<Collection<Transaction>>
  reverseTransaction: (
    transactionId: string,
    reversal: Reversal,
    idempotencyKey: string,
  ) => Promise<Transaction>
  /** Called after any confirmed movement or reversal. */
  onMoved: (transaction: Transaction) => void
  onBack: () => void
}

type Move = (walletId: string, movement: Movement, idempotencyKey: string) => Promise<Transaction>

/**
 * One member, from GET /api/v1/members/:id, and their wallets, from their own
 * endpoint once the member is found, with the form that moves their points
 * and each wallet's transaction history.
 */
export function MemberDetails({
  memberId,
  getMember,
  listMemberWallets,
  earnPoints,
  redeemPoints,
  listWalletTransactions,
  reverseTransaction,
  onMoved,
  onBack,
}: Props) {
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
          {member.data.wallets.length > 0 && (
            <TransactionForm
              wallets={member.data.wallets}
              earnPoints={earnPoints}
              redeemPoints={redeemPoints}
              onMoved={onMoved}
            />
          )}
          {member.data.wallets.map((wallet) => (
            <TransactionHistory
              key={wallet.id}
              walletId={wallet.id}
              listWalletTransactions={listWalletTransactions}
              reverseTransaction={reverseTransaction}
              onReversed={onMoved}
            />
          ))}
        </>
      )}
    </section>
  )
}
