import { queryOptions, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ApiSettings, Page } from '../api/types.ts'
import { queryKeys } from './keys.ts'

export type GetSettings = () => Promise<ApiSettings>

/**
 * The API's limits in force (API D71), read once: they change only with the
 * API's configuration, and a new build of the client is not needed for it.
 */
export function settingsQuery(getSettings: GetSettings) {
  return queryOptions({
    queryKey: queryKeys.settings,
    queryFn: getSettings,
    staleTime: Number.POSITIVE_INFINITY,
  })
}

/** The limits in force, for a view that shows or checks them. */
export function useSettings(getSettings: GetSettings) {
  return useQuery(settingsQuery(getSettings))
}

/** The first page of the largest size the API allows, to read a list whole. */
export function largestPage(settings: ApiSettings): Page {
  return { number: 1, size: settings.pagination.maxSize }
}

/**
 * A function that reads the settings, from the cache once loaded, for work
 * outside rendering, such as a download.
 */
export function useLoadSettings(getSettings: GetSettings): GetSettings {
  const queryClient = useQueryClient()
  return () => queryClient.ensureQueryData(settingsQuery(getSettings))
}

/** A list read whole, in one page of the largest size the API allows. */
export function useWholeList<T>(
  getSettings: GetSettings,
  list: (page: Page) => Promise<T>,
): () => Promise<T> {
  const loadSettings = useLoadSettings(getSettings)
  return async () => list(largestPage(await loadSettings()))
}
