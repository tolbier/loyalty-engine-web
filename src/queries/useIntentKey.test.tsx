import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useIntentKey } from './useIntentKey.ts'

describe('useIntentKey', () => {
  it('[FE_4_2] keeps one key across renders, so retries of an intent reuse it', () => {
    const { result, rerender } = renderHook(() => useIntentKey())
    const first = result.current.key

    rerender()

    expect(result.current.key).toBe(first)
    expect(first).toMatch(/^[0-9a-f-]{36}$/)
  })

  it('[FE_4_2] starts a new intent with a new key', () => {
    const { result } = renderHook(() => useIntentKey())
    const first = result.current.key

    act(() => result.current.renew())

    expect(result.current.key).not.toBe(first)
  })

  it('[FE_4_2] gives each form its own key', () => {
    const a = renderHook(() => useIntentKey()).result.current.key
    const b = renderHook(() => useIntentKey()).result.current.key

    expect(a).not.toBe(b)
  })
})
