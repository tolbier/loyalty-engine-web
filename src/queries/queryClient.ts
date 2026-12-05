import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'
import { ApiError, NetworkError } from '../api/errors.ts'
import { replaceSession } from '../session/sessionCache.ts'
import { queryKeys } from './keys.ts'

/**
 * A read is retried once when no response arrived, since the network may
 * recover; an answer of the API, even an error, is final.
 */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  return error instanceof NetworkError && failureCount < 1
}

const isUnauthenticated = (error: unknown) => error instanceof ApiError && error.status === 401

/**
 * The app's cache of server state. Writes are never retried on their own. A
 * `401` of a signed-in user's request means the session expired: the cache
 * drops it with its data, so the sections send the user to sign in.
 */
export function createQueryClient(): QueryClient {
  const client: QueryClient = new QueryClient({
    queryCache: new QueryCache({
      onError: (error, query) => {
        if (isUnauthenticated(error) && query.queryKey[0] !== queryKeys.session[0]) endSession()
      },
    }),
    mutationCache: new MutationCache({
      onError: (error) => {
        if (isUnauthenticated(error)) endSession()
      },
    }),
    defaultOptions: {
      queries: { retry: shouldRetry },
      mutations: { retry: false },
    },
  })

  // Only a signed-in user's session can expire; a visitor's 401 changes nothing.
  function endSession() {
    if (client.getQueryData(queryKeys.session)) replaceSession(client, null)
  }

  return client
}
