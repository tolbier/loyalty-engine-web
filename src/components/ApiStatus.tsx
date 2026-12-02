import { useEffect, useState } from 'react'
import { ApiError, NetworkError, ResponseFormatError } from '../api/errors.ts'
import type { Health } from '../api/types.ts'

type Props = {
  getHealth: () => Promise<Health>
}

type State = { kind: 'checking' } | { kind: 'available' } | { kind: 'failed'; message: string }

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

/** Shows whether the API is ready, from one GET /api/health on mount. */
export function ApiStatus({ getHealth }: Props) {
  const [state, setState] = useState<State>({ kind: 'checking' })

  useEffect(() => {
    let active = true
    getHealth().then(
      () => active && setState({ kind: 'available' }),
      (error: unknown) => active && setState({ kind: 'failed', message: failureMessage(error) }),
    )
    return () => {
      active = false
    }
  }, [getHealth])

  return (
    <p role="status">
      {state.kind === 'checking' && 'Checking the API…'}
      {state.kind === 'available' && 'API available'}
      {state.kind === 'failed' && state.message}
    </p>
  )
}
