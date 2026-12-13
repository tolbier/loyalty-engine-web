import { describe, expect, it } from 'vitest'
import type { Session } from '../api/types.ts'
import { queryKeys } from '../queries/keys.ts'
import { createQueryClient } from '../queries/queryClient.ts'
import { replaceSession } from './sessionCache.ts'

describe('replaceSession', () => {
  it('[FE_8_5] is not undone by a /me sent before it that answers after it', async () => {
    const client = createQueryClient()
    let answer: (session: Session | null) => void = () => undefined
    const late = client
      .fetchQuery({
        queryKey: queryKeys.session,
        queryFn: () => new Promise<Session | null>((resolve) => (answer = resolve)),
      })
      .catch(() => undefined)
    const session = { user: { id: 'u-1' } } as unknown as Session

    replaceSession(client, session)
    answer(null)
    await late

    expect(client.getQueryData(queryKeys.session)).toEqual(session)
  })
})
