import type { Page } from '../api/types.ts'

/** Reads `?page=2&size=10`; any other value means the API's first page. */
export function pageFrom(params: URLSearchParams): Page | undefined {
  const number = Number(params.get('page'))
  const size = Number(params.get('size'))
  const valid = (n: number) => Number.isInteger(n) && n >= 1
  return valid(number) && valid(size) ? { number, size } : undefined
}
