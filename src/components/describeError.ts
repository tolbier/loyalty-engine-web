import { ApiError, NetworkError, ResponseFormatError } from '../api/errors.ts'

/** A short, user-facing reason for a failed API call. */
export function describeError(error: unknown): string {
  if (error instanceof NetworkError) return 'the API could not be reached'
  if (error instanceof ApiError) return `the API answered ${error.status}`
  if (error instanceof ResponseFormatError) return `unexpected response (${error.status})`
  return 'unexpected error'
}
