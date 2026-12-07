import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import type { Collection, Page, Wallet } from '../api/types.ts'
import { usePartnerKeys } from '../queries/partnerScope.tsx'
import { formatBalances } from './balances.ts'
import { describeError } from './describeError.ts'
import { Pagination } from './Pagination.tsx'
import { TableScroll } from './TableScroll.tsx'

type Props = {
  memberId: string
  listMemberWallets: (memberId: string, page?: Page) => Promise<Collection<Wallet>>
}

/** A member's wallets and balances, from GET /api/v1/members/:id/wallets, a page at a time. */
export function WalletList({ memberId, listMemberWallets }: Props) {
  const [page, setPage] = useState<Page | undefined>(undefined)
  const keys = usePartnerKeys()
  const wallets = useQuery({
    queryKey: keys.members.wallets(memberId, page),
    queryFn: () => listMemberWallets(memberId, page),
  })

  if (wallets.isPending) return <p>Loading wallets…</p>
  if (wallets.isError) return <p role="alert">Could not load the wallets: {describeError(wallets.error)}.</p>

  const { items, total, pages } = wallets.data
  if (items.length === 0) return <p>This member has no wallets.</p>

  return (
    <>
      <TableScroll label="Wallets">
        <table>
          <caption>Wallets</caption>
          <thead>
            <tr>
              <th scope="col">Wallet</th>
              <th scope="col" className="num">
                Balance
              </th>
            </tr>
          </thead>
          <tbody>
            {items.map((wallet) => (
              <tr key={wallet.id}>
                <td>{wallet.id}</td>
                <td className="num">{formatBalances(wallet.accounts)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableScroll>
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
