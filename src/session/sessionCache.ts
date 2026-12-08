import type { QueryClient } from '@tanstack/react-query'
import type { Session } from '../api/types.ts'
import { queryKeys } from '../queries/keys.ts'

/**
 * Keeps a new session, or none, in the cache, after dropping every query of
 * the previous one: each user reaches only their partner's data (API D45),
 * so none of it may outlive a sign-in, a sign-out, or an expired session.
 */
export function replaceSession(client: QueryClient, session: Session | null): void {
  // A /me still in flight was sent for the previous session: cancelled, its
  // late answer cannot undo this one.
  void client.cancelQueries({ queryKey: queryKeys.session })
  // The session's own query stays, so the views that watch it see the change.
  client.removeQueries({ predicate: (query) => query.queryKey[0] !== queryKeys.session[0] })
  client.setQueryData(queryKeys.session, session)
}
