import type { QueryClient } from '@tanstack/react-query'

/** Everything the query and mutation caches hold, as text, to look for a secret in it. */
export function cachedData(client: QueryClient): string {
  const queries = client
    .getQueryCache()
    .getAll()
    .map((query) => query.state.data)
  const mutations = client
    .getMutationCache()
    .getAll()
    .map((mutation) => [mutation.state.data, mutation.state.variables])
  return JSON.stringify([queries, mutations])
}
