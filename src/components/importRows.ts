import type { ImportRow } from '../api/types.ts'
import { formatPoints } from './transactionFormat.ts'

/** Why a row failed, by the API's code (API D68); another code shows as it is. */
const REASONS: Record<string, string> = {
  unknown_customer: 'The partner has no such customer',
  insufficient_balance: 'The customer does not have enough points',
  program_not_found: 'No program uses this currency',
  idempotency_key_reused: 'Another operation used this operationId',
  amount_not_positive: 'The amount is not positive',
  amount_too_large: 'The amount is too large',
  external_reference_too_long: 'The external reference is too long',
  email_mismatch: 'The customer has another email',
  already_enrolled: 'Another customer has this email',
  name_required: 'A new customer needs a name',
  email_required: 'A new customer needs an email',
  name_too_long: 'The name is too long',
  customer_reference_too_long: 'The customer reference is too long',
  email_invalid_format: 'The email is not valid',
  internal_error: 'Unexpected error',
}

export const reasonText = (reason: string): string => REASONS[reason] ?? reason

/** What a row is, as people name it. */
export function rowKind(row: ImportRow): string {
  if (row.record === 'customer') return 'Customer'
  return row.data.type === 'earn' ? 'Earn' : 'Redemption'
}

/** A customer's name and email, or the points of an operation, signed. */
export function rowDetails(row: ImportRow): string {
  if (row.record === 'customer') return [row.data.name, row.data.email].filter(Boolean).join(', ')
  const { type, amount, currency } = row.data
  return formatPoints([{ amount: type === 'earn' ? amount : -amount, currency }])
}

/**
 * Failed rows as a JSON Lines file to correct and upload again: each as its
 * file had it, with the reason it failed, which the API ignores.
 */
export function failedRowsFile(rows: ImportRow[]): string {
  return rows
    .map(({ record, customerReference, data, reason }) => {
      const given = Object.fromEntries(Object.entries(data).filter(([, value]) => value !== null))
      return `${JSON.stringify({ record, customerReference, ...given, reason })}\n`
    })
    .join('')
}
