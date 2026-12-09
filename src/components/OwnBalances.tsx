import { useQuery } from '@tanstack/react-query'
import type { MemberAccount } from '../api/types.ts'
import { queryKeys } from '../queries/keys.ts'
import { describeError } from './describeError.ts'
import { formatNumber } from './numbers.ts'

type Props = {
  listOwnAccounts: () => Promise<MemberAccount[]>
}

/** The member's balance in every program, each with its partner and currency. */
export function OwnBalances({ listOwnAccounts }: Props) {
  const accounts = useQuery({ queryKey: queryKeys.wallet.accounts, queryFn: listOwnAccounts })

  return (
    <section aria-labelledby="own-balances-heading">
      <h2 id="own-balances-heading">Balances</h2>
      {accounts.isPending && <p>Loading balances…</p>}
      {accounts.isError && <p role="alert">Could not load balances: {describeError(accounts.error)}.</p>}
      {accounts.isSuccess && accounts.data.length === 0 && <p className="empty-state">No points yet.</p>}
      {accounts.isSuccess && accounts.data.length > 0 && (
        <table aria-label="Balances">
          <thead>
            <tr>
              <th scope="col">Program</th>
              <th scope="col" className="num">
                Balance
              </th>
            </tr>
          </thead>
          <tbody>
            {accounts.data.map(({ partnerName, programName, currency, balance }) => (
              <tr key={`${partnerName}/${programName}/${currency}`}>
                <td>
                  {programName} <span className="muted">{partnerName}</span>
                </td>
                <td className="num">
                  {formatNumber(balance)} {currency}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}
