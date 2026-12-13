import { describe, expect, it } from 'vitest'
import { formatBalances } from './balances.ts'

describe('formatBalances', () => {
  it('[FE_2_7] sums the balances per currency, in the order they first appear', () => {
    expect(
      formatBalances([
        { currency: 'ACME', balance: 5 },
        { currency: 'BETA', balance: 3 },
        { currency: 'ACME', balance: 10 },
      ]),
    ).toBe('15 ACME, 3 BETA')
  })

  it('[FE_2_7] says there are no points when there are no accounts', () => {
    expect(formatBalances([])).toBe('No points')
  })

  it('[FE_7_8] separates the thousands', () => {
    expect(formatBalances([{ currency: 'ACME', balance: 5324034 }])).toBe('5,324,034 ACME')
  })
})
