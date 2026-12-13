import { describe, expect, it } from 'vitest'
import { formatNumber } from './numbers.ts'

describe('formatNumber', () => {
  it('[FE_7_8] separates the thousands, with the sign of a negative number', () => {
    expect(formatNumber(5345357)).toBe('5,345,357')
    expect(formatNumber(-1200)).toBe('-1,200')
    expect(formatNumber(70)).toBe('70')
  })
})
