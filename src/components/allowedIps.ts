import { ApiError } from '../api/errors.ts'

/** Where the API points an error of a key's address ranges (API step 11.3). */
const POINTER = '/data/attributes/allowedIps'

/**
 * The address ranges a user typed, one per line or separated by commas or
 * spaces, without blanks; the API checks and canonicalizes each one.
 */
export function parseAllowedIps(text: string): string[] {
  return text.split(/[\s,]+/).filter((range) => range !== '')
}

/** A key's ranges for reading, or that any address is accepted. */
export function describeAllowedIps(allowedIps: string[]): string {
  return allowedIps.length > 0 ? allowedIps.join(', ') : 'Any address'
}

/** The error of a 422 on the ranges, or null when it is another failure. */
export function allowedIpsErrorFrom(error: unknown): string | null {
  if (!(error instanceof ApiError) || error.status !== 422) return null
  const onRanges = error.errors.find((e) => e.pointer === POINTER)
  return onRanges ? (onRanges.detail ?? onRanges.title) : null
}
