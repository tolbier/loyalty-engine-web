import { QueryClient } from '@tanstack/react-query'
import { NetworkError } from '../api/errors.ts'

/**
 * A read is retried once when no response arrived, since the network may
 * recover; an answer of the API, even an error, is final.
 */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  return error instanceof NetworkError && failureCount < 1
}

/** The app's cache of server state. Writes are never retried on their own. */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: shouldRetry },
      mutations: { retry: false },
    },
  })
}
