import type { Points, Transaction } from '../api/types.ts'
import { formatNumber } from './numbers.ts'

/** How each kind of transaction is named to people. */
export const KIND_LABELS: Record<Transaction['kind'], string> = {
  earn: 'Earn',
  redeem: 'Redemption',
  reversal: 'Reversal',
}

/** The points a transaction moved for the member, signed, such as "+100 ACME". */
export const formatPoints = (points: Points[]) =>
  points
    .map(({ amount, currency }) => `${amount > 0 ? '+' : ''}${formatNumber(amount)} ${currency}`)
    .join(', ')

export const formatDate = (iso: string) => new Date(iso).toLocaleString()
