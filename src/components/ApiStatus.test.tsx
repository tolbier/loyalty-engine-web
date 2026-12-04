import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ApiError, NetworkError, ResponseFormatError } from '../api/errors.ts'
import type { Health } from '../api/types.ts'
import { renderWithQueries } from '../test/renderWithQueries.tsx'
import { ApiStatus } from './ApiStatus.tsx'

const never = () => new Promise<Health>(() => {})

describe('ApiStatus', () => {
  it('shows that the API is being checked while the request is pending', () => {
    renderWithQueries(<ApiStatus getHealth={never} />)

    expect(screen.getByRole('status')).toHaveTextContent('Checking the API…')
  })

  it('shows the API as available when the health check succeeds', async () => {
    renderWithQueries(<ApiStatus getHealth={() => Promise.resolve({ status: 'ok' })} />)

    expect(await screen.findByText('API available')).toBeInTheDocument()
  })

  it('shows the API as unavailable when it answers 503', async () => {
    const error = new ApiError(503, [
      { status: 503, code: 'service_unavailable', title: 'Service Unavailable' },
    ])
    renderWithQueries(<ApiStatus getHealth={() => Promise.reject(error)} />)

    expect(await screen.findByText('API unavailable: it is running but not ready (503)')).toBeInTheDocument()
  })

  it('shows the API as unreachable after a network or CORS failure', async () => {
    renderWithQueries(<ApiStatus getHealth={() => Promise.reject(new NetworkError())} />)

    expect(
      await screen.findByText('API unreachable: check that it is running and allows this origin (CORS)'),
    ).toBeInTheDocument()
  })

  it('shows the API as unavailable after an unexpected response', async () => {
    renderWithQueries(
      <ApiStatus getHealth={() => Promise.reject(new ResponseFormatError(502, 'the body is not JSON'))} />,
    )

    expect(await screen.findByText('API unavailable: unexpected response (502)')).toBeInTheDocument()
  })
})
