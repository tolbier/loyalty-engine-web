import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import type { Collection, Page, Program, Wallet } from '../api/types.ts'
import { usePartnerKeys } from '../queries/partnerScope.tsx'
import { formatBalances } from './balances.ts'
import { describeError } from './describeError.ts'
import { Pagination } from './Pagination.tsx'
import { TableScroll } from './TableScroll.tsx'

type Props = {
  memberId: string
  listMemberWallets: (memberId: string, page?: Page) => Promise<Collection<Wallet>>
  listPrograms: () => Promise<Collection<Program>>
}

/**
 * A member's balances by program, from GET /api/v1/members/:id/wallets, a
 * page at a time. A program that is not among the loaded ones shows as its
 * currency.
 */
export function WalletList({ memberId, listMemberWallets, listPrograms }: Props) {
  const [page, setPage] = useState<Page | undefined>(undefined)
  const keys = usePartnerKeys()
  const wallets = useQuery({
    queryKey: keys.members.wallets(memberId, page),
    queryFn: () => listMemberWallets(memberId, page),
  })

  const programs = useQuery({ queryKey: keys.programs, queryFn: listPrograms })

  if (wallets.isPending) return <p>Loading wallets…</p>
  if (wallets.isError) return <p role="alert">Could not load the wallets: {describeError(wallets.error)}.</p>

  const { items, total, pages } = wallets.data
  if (items.length === 0) return <p>This member has no wallets.</p>

  const several = pages.prev !== null || pages.next !== null
  const programName = (currency: string) =>
    programs.data?.items.find((program) => program.currency === currency)?.name ?? currency

  return (
    <section aria-labelledby="wallets-heading">
      <h3 id="wallets-heading">Wallets</h3>
      <TableScroll label="Wallets">
        <table aria-label="Wallets">
          <thead>
            <tr>
              <th scope="col">Program</th>
              <th scope="col" className="num">
                Balance
              </th>
              <th scope="col">Wallet</th>
            </tr>
          </thead>
          <tbody>
            {items.flatMap(({ id, accounts }) =>
              accounts.length === 0 ? (
                <tr key={id}>
                  <td />
                  <td className="num muted">{formatBalances(accounts)}</td>
                  <td className="wrap muted">{id}</td>
                </tr>
              ) : (
                accounts.map((account) => (
                  <tr key={`${id}/${account.currency}`}>
                    <td>{programName(account.currency)}</td>
                    <td className="num num--main">{formatBalances([account])}</td>
                    <td className="wrap muted">{id}</td>
                  </tr>
                ))
              ),
            )}
          </tbody>
        </table>
      </TableScroll>
      {several && (
        <Pagination
          label="Wallets pages"
          pages={pages}
          total={total}
          noun={['wallet', 'wallets']}
          onPage={setPage}
        />
      )}
    </section>
  )
}
