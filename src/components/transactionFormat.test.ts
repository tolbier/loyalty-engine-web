import { describe, expect, it } from 'vitest'
import { formatPoints } from './transactionFormat.ts'

describe('formatPoints', () => {
  it('[FE_7_8] signs the points and separates the thousands', () => {
    expect(formatPoints([{ amount: 1500, currency: 'ACME' }])).toBe('+1,500 ACME')
    expect(formatPoints([{ amount: -2000, currency: 'ACME' }])).toBe('-2,000 ACME')
  })
})
