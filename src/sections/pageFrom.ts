import type { Page } from '../api/types.ts'

/**
 * Reads `?page=2&size=10`, or with a prefix such as `transactions-`, its own
 * `?transactions-page=2&transactions-size=10`, so two lists of a view keep
 * their pages apart; any other value means the API's first page.
 */
export function pageFrom(params: URLSearchParams, prefix = ''): Page | undefined {
  const number = Number(params.get(`${prefix}page`))
  const size = Number(params.get(`${prefix}size`))
  const valid = (n: number) => Number.isInteger(n) && n >= 1
  return valid(number) && valid(size) ? { number, size } : undefined
}

/** The URL's search parameters with a list's page set, keeping the others. */
export function withPage(params: URLSearchParams, { number, size }: Page, prefix = ''): URLSearchParams {
  const next = new URLSearchParams(params)
  next.set(`${prefix}page`, String(number))
  next.set(`${prefix}size`, String(size))
  return next
}

/** The prefix of the partner's transactions' page in the URL. */
export const TRANSACTIONS_PAGE = 'transactions-'
