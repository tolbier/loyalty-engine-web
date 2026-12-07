import type { Account } from '../api/types.ts'
import { formatNumber } from './numbers.ts'

/**
 * Balances in several currencies cannot be added, so they are summed per
 * currency, in the order they first appear, and shown as "120 ACME, 5 BETA".
 */
export function formatBalances(accounts: Account[]): string {
  if (accounts.length === 0) return 'No points'

  const totals = new Map<string, number>()
  for (const { currency, balance } of accounts) {
    totals.set(currency, (totals.get(currency) ?? 0) + balance)
  }
  return [...totals].map(([currency, balance]) => `${formatNumber(balance)} ${currency}`).join(', ')
}
