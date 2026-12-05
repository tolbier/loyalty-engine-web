import { QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { createQueryClient } from '../queries/queryClient.ts'

/**
 * Renders with a fresh cache of the app, so each test starts clean, that never
 * retries; the result also holds the client, to read or seed the cache.
 */
export function renderWithQueries(ui: ReactElement) {
  const client = createQueryClient()
  client.setDefaultOptions({ queries: { retry: false }, mutations: { retry: false } })
  return { client, ...render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>) }
}
