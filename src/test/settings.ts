import type { ApiSettings } from '../api/types.ts'

/** The API's limits in force by default, as tests give them (API D71). */
export const defaultSettings: ApiSettings = {
  imports: { maxBytes: 10_000_000, maxLines: 50_000 },
  pagination: { maxSize: 100 },
}

/** Answers the given limits, the defaults unless a test chooses others. */
export const settingsOf =
  (settings: ApiSettings = defaultSettings) =>
  (): Promise<ApiSettings> =>
    Promise.resolve(settings)
