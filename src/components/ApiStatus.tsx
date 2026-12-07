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

type Indicator = { message: string; shape: string; state: 'checking' | 'up' | 'down' }

function indicatorOf(health: { isPending: boolean; isSuccess: boolean; error: unknown }): Indicator {
  if (health.isPending) return { message: 'Checking the API…', shape: '○', state: 'checking' }
  if (health.isSuccess) return { message: 'API available', shape: '●', state: 'up' }
  return { message: failureMessage(health.error), shape: '✕', state: 'down' }
}

/**
 * Shows whether the API is ready, from GET /api/health, as *API* and an
 * indicator whose shape, as well as its color, tells the state apart, named
 * with the full message, which its tooltip shows on hover (D25).
 */
export function ApiStatus({ getHealth }: Props) {
  const health = useQuery({ queryKey: queryKeys.health, queryFn: getHealth })
  const { message, shape, state } = indicatorOf(health)

  return (
    <p role="status" className="api-status">
      API{' '}
      <span
        role="img"
        aria-label={message}
        data-tooltip={message}
        className={`api-status__dot api-status__dot--${state}`}
      >
        {shape}
      </span>
    </p>
  )
}
