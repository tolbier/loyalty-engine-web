import { useQuery } from '@tanstack/react-query'
import { ApiError, NetworkError, ResponseFormatError } from '../api/errors.ts'
import type { Health } from '../api/types.ts'
import { queryKeys } from '../queries/keys.ts'

type Props = {
  getHealth: () => Promise<Health>
}

function failureMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 503) {
    return 'API unavailable: it is running but not ready (503)'
  }
  if (error instanceof NetworkError) {
    return 'API unreachable: check that it is running and allows this origin (CORS)'
  }
  if (error instanceof ApiError || error instanceof ResponseFormatError) {
    return `API unavailable: unexpected response (${error.status})`
  }
  return 'API unavailable: unexpected error'
}

/** Shows whether the API is ready, from GET /api/health. */
export function ApiStatus({ getHealth }: Props) {
  const health = useQuery({ queryKey: queryKeys.health, queryFn: getHealth })

  return (
    <p role="status">
      {health.isPending && 'Checking the API…'}
      {health.isSuccess && 'API available'}
      {health.isError && failureMessage(health.error)}
    </p>
  )
}
