import { useEffect, useState } from 'react'
import type { Collection, Page, Wallet } from '../api/types.ts'
import { formatBalances } from './balances.ts'
import { describeError } from './describeError.ts'
import { Pagination } from './Pagination.tsx'

type Props = {
  memberId: string
  listMemberWallets: (memberId: string, page?: Page) => Promise<Collection<Wallet>>
}

type State =
  | { kind: 'loading' }
  | { kind: 'loaded'; wallets: Collection<Wallet> }
  | { kind: 'failed'; reason: string }

/** A member's wallets and balances, from GET /api/members/:id/wallets, a page at a time. */
export function WalletList({ memberId, listMemberWallets }: Props) {
  const [page, setPage] = useState<Page | undefined>(undefined)
  const [state, setState] = useState<State>({ kind: 'loading' })

  useEffect(() => {
    let active = true
    setState({ kind: 'loading' })
    listMemberWallets(memberId, page).then(
      (wallets) => active && setState({ kind: 'loaded', wallets }),
      (error: unknown) => active && setState({ kind: 'failed', reason: describeError(error) }),
    )
    return () => {
      active = false
    }
  }, [listMemberWallets, memberId, page])

  if (state.kind === 'loading') return <p>Loading wallets…</p>
  if (state.kind === 'failed') return <p role="alert">Could not load the wallets: {state.reason}.</p>

  const { items, total, pages } = state.wallets
  if (items.length === 0) return <p>This member has no wallets.</p>

  return (
    <>
      <table>
        <caption>Wallets</caption>
        <thead>
          <tr>
            <th scope="col">Wallet</th>
            <th scope="col">Balance</th>
          </tr>
        </thead>
        <tbody>
          {items.map((wallet) => (
            <tr key={wallet.id}>
              <td>{wallet.id}</td>
              <td>{formatBalances(wallet.accounts)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Pagination
        label="Wallets pages"
        pages={pages}
        total={total}
        noun={['wallet', 'wallets']}
        onPage={setPage}
      />
    </>
  )
}
