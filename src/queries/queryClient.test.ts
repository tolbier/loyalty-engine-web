import { describe, expect, it } from 'vitest'
import { ApiError, NetworkError, ResponseFormatError } from '../api/errors.ts'
import { queryKeys } from './keys.ts'
import { createQueryClient, shouldRetry } from './queryClient.ts'

describe('shouldRetry', () => {
  it('[FE_3_5] retries a read once after a network failure', () => {
    expect(shouldRetry(0, new NetworkError())).toBe(true)
    expect(shouldRetry(1, new NetworkError())).toBe(false)
  })

  it('[FE_3_5] does not retry an answer of the API, whatever its status', () => {
    expect(shouldRetry(0, new ApiError(404, []))).toBe(false)
    expect(shouldRetry(0, new ApiError(503, []))).toBe(false)
    expect(shouldRetry(0, new ResponseFormatError(200, 'bad'))).toBe(false)
  })
})

describe('createQueryClient', () => {
  it('[FE_3_5] never retries a write on its own', () => {
    expect(createQueryClient().getDefaultOptions().mutations?.retry).toBe(false)
  })
})

describe('the session in the cache', () => {
  const session = {
    user: { id: 'u-1', email: 'ada@example.com', operator: false, partnerId: 'p-1' },
    csrfToken: 't',
  }
  const failingWrite = (error: ApiError) => {
    const client = createQueryClient()
    client.setQueryData(queryKeys.session, session)
    const mutation = client.getMutationCache().build(client, { mutationFn: () => Promise.reject(error) })
    return { client, done: mutation.execute(undefined).catch(() => undefined) }
  }

  it("[FE_8_5] ends when a signed-in user's write answers 401", async () => {
    const { client, done } = failingWrite(
      new ApiError(401, [{ status: 401, code: 'unauthenticated', title: 'Unauthorized' }]),
    )
    await done
    expect(client.getQueryData(queryKeys.session)).toBeNull()
  })

  it('[FE_8_5] stays when an invalid or expired sign-in link answers 401', async () => {
    const { client, done } = failingWrite(
      new ApiError(401, [{ status: 401, code: 'invalid_sign_in_link', title: 'Unauthorized' }]),
    )
    await done
    expect(client.getQueryData(queryKeys.session)).toEqual(session)
  })
})
