import { useQuery } from '@tanstack/react-query'
import { ApiError } from '../api/errors.ts'
import type {
  Collection,
  Member,
  Movement,
  Page,
  Program,
  Reversal,
  Transaction,
  Wallet,
} from '../api/types.ts'
import { usePartnerKeys } from '../queries/partnerScope.tsx'
import { describeError } from './describeError.ts'
import { PageLayout } from './PageLayout.tsx'
import { TransactionForm } from './TransactionForm.tsx'
import { TransactionHistory } from './TransactionHistory.tsx'
import { WalletList } from './WalletList.tsx'

type Props = {
  memberId: string
  getMember: (id: string) => Promise<Member>
  listMemberWallets: (memberId: string, page?: Page) => Promise<Collection<Wallet>>
  listPrograms: () => Promise<Collection<Program>>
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
 * endpoint once the member is found, above each wallet's transaction
 * history, with the form that moves their points in the partner's
 * programs.
 */
export function MemberDetails({
  memberId,
  getMember,
  listMemberWallets,
  listPrograms,
  earnPoints,
  redeemPoints,
  listWalletTransactions,
  reverseTransaction,
  onMoved,
  onBack,
}: Props) {
  const keys = usePartnerKeys()
  const member = useQuery({ queryKey: keys.members.one(memberId), queryFn: () => getMember(memberId) })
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
          <PageLayout
            lead={
              <WalletList
                memberId={memberId}
                listMemberWallets={listMemberWallets}
                listPrograms={listPrograms}
              />
            }
            side={
              member.data.wallets.length > 0 && (
                <Points
                  wallets={member.data.wallets}
                  listPrograms={listPrograms}
                  earnPoints={earnPoints}
                  redeemPoints={redeemPoints}
                  onMoved={onMoved}
                />
              )
            }
          >
            {member.data.wallets.map((wallet) => (
              <TransactionHistory
                key={wallet.id}
                walletId={wallet.id}
                listWalletTransactions={listWalletTransactions}
                reverseTransaction={reverseTransaction}
                onReversed={onMoved}
              />
            ))}
          </PageLayout>
        </>
      )}
    </section>
  )
}

type PointsProps = {
  wallets: Wallet[]
  listPrograms: () => Promise<Collection<Program>>
  earnPoints: Move
  redeemPoints: Move
  onMoved: (transaction: Transaction) => void
}

/** The points form, in the partner's programs once they are loaded. */
function Points({ wallets, listPrograms, earnPoints, redeemPoints, onMoved }: PointsProps) {
  const keys = usePartnerKeys()
  const programs = useQuery({ queryKey: keys.programs, queryFn: listPrograms })

  if (programs.isPending) return <p>Loading programs…</p>
  if (programs.isError)
    return <p role="alert">Could not load the programs: {describeError(programs.error)}.</p>
  if (programs.data.items.length === 0) return <p>Your partner has no programs yet.</p>

  return (
    <TransactionForm
      wallets={wallets}
      programs={programs.data.items}
      earnPoints={earnPoints}
      redeemPoints={redeemPoints}
      onMoved={onMoved}
    />
  )
}
