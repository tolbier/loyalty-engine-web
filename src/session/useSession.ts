import { useQuery } from '@tanstack/react-query'
import { ApiError } from '../api/errors.ts'
import type { Session } from '../api/types.ts'
import { queryKeys } from '../queries/keys.ts'

export type SessionApi = {
  getCurrentUser: () => Promise<Session>
}

/**
 * The session of the API's cookie, or null when nobody is signed in: the API
 * answers 401 then. Any other failure is an error, not a sign-out.
 */
export function useSession(api: SessionApi) {
  return useQuery({
    queryKey: queryKeys.session,
    queryFn: async (): Promise<Session | null> => {
      try {
        return await api.getCurrentUser()
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null
        throw error
      }
    },
    staleTime: Number.POSITIVE_INFINITY,
  })
}
