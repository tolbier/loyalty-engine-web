import { describe, expect, it } from 'vitest'
import { ApiError, NetworkError, ResponseFormatError } from '../api/errors.ts'
import { createQueryClient, shouldRetry } from './queryClient.ts'

describe('shouldRetry', () => {
  it('retries a read once after a network failure', () => {
    expect(shouldRetry(0, new NetworkError())).toBe(true)
    expect(shouldRetry(1, new NetworkError())).toBe(false)
  })

  it('does not retry an answer of the API, whatever its status', () => {
    expect(shouldRetry(0, new ApiError(404, []))).toBe(false)
    expect(shouldRetry(0, new ApiError(503, []))).toBe(false)
    expect(shouldRetry(0, new ResponseFormatError(200, 'bad'))).toBe(false)
  })
})

describe('createQueryClient', () => {
  it('never retries a write on its own', () => {
    expect(createQueryClient().getDefaultOptions().mutations?.retry).toBe(false)
  })
})
