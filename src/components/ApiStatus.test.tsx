import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ApiError, NetworkError, ResponseFormatError } from '../api/errors.ts'
import type { Health } from '../api/types.ts'
import { renderWithQueries } from '../test/renderWithQueries.tsx'
import { ApiStatus } from './ApiStatus.tsx'

const never = () => new Promise<Health>(() => {})

/** The status's indicator, named with the full message, which its tooltip shows, and its shape. */
async function indicator(message: string) {
  const dot = await screen.findByRole('img', { name: message })
  expect(dot).toHaveAttribute('data-tooltip', message)
  expect(screen.getByRole('status')).toHaveTextContent(/^API/)
  return dot
}

describe('ApiStatus', () => {
  it('[FE_7_9] shows that the API is being checked while the request is pending', async () => {
    renderWithQueries(<ApiStatus getHealth={never} />)

    expect((await indicator('Checking the API…')).textContent).toBe('○')
  })

  it('[FE_7_9] shows the API as available when the health check succeeds', async () => {
    renderWithQueries(<ApiStatus getHealth={() => Promise.resolve({ status: 'ok' })} />)

    const dot = await indicator('API available')
    expect(dot.textContent).toBe('●')
    expect(dot).toHaveClass('api-status__dot--up')
  })

  it('[FE_7_9] shows the API as unavailable when it answers 503', async () => {
    const error = new ApiError(503, [
      { status: 503, code: 'service_unavailable', title: 'Service Unavailable' },
    ])
    renderWithQueries(<ApiStatus getHealth={() => Promise.reject(error)} />)

    const dot = await indicator('API unavailable: it is running but not ready (503)')
    expect(dot.textContent).toBe('✕')
    expect(dot).toHaveClass('api-status__dot--down')
  })

  it('[FE_7_9] shows the API as unreachable after a network or CORS failure', async () => {
    renderWithQueries(<ApiStatus getHealth={() => Promise.reject(new NetworkError())} />)

    await indicator('API unreachable: check that it is running and allows this origin (CORS)')
  })

  it('[FE_7_9] shows the API as unavailable after an unexpected response', async () => {
    renderWithQueries(
      <ApiStatus getHealth={() => Promise.reject(new ResponseFormatError(502, 'the body is not JSON'))} />,
    )

    await indicator('API unavailable: unexpected response (502)')
  })
})
