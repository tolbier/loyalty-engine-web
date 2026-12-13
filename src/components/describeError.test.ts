import { describe, expect, it } from 'vitest'
import { ApiError, NetworkError, ResponseFormatError } from '../api/errors.ts'
import { describeError } from './describeError.ts'

describe('describeError', () => {
  it.each([
    [new NetworkError(), 'the API could not be reached'],
    [
      new ApiError(500, [{ status: 500, code: 'internal_server_error', title: 'Internal Server Error' }]),
      'the API answered 500',
    ],
    [new ResponseFormatError(502, 'the body is not JSON'), 'unexpected response (502)'],
    [new Error('boom'), 'unexpected error'],
  ])('[FE_1_8] describes %o as "%s"', (error, reason) => {
    expect(describeError(error)).toBe(reason)
  })
})
