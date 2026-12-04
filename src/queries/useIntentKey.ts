import { useCallback, useState } from 'react'

export type IntentKey = {
  /** The Idempotency-Key of the current intent, reused by its retries. */
  key: string
  /** Starts a new intent, after the current one succeeded or was abandoned. */
  renew: () => void
}

/**
 * One idempotency key per user intent (D17): a form keeps the same key while
 * the user retries a submission, and renews it once that intent is settled,
 * so the API applies a movement at most once.
 */
export function useIntentKey(): IntentKey {
  const [key, setKey] = useState(() => crypto.randomUUID())
  const renew = useCallback(() => setKey(crypto.randomUUID()), [])
  return { key, renew }
}
