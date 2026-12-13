import { describe, expect, it } from 'vitest'
import { sectionsFor } from './access.ts'

describe('sectionsFor', () => {
  it('[FE_9_1] opens each section to its role only: Operator, Partner, and Wallet', () => {
    expect(sectionsFor(['partner_user']).map((s) => s.path)).toEqual(['/partner'])
    expect(sectionsFor(['operator']).map((s) => s.path)).toEqual(['/operator'])
    expect(sectionsFor(['member']).map((s) => s.path)).toEqual(['/wallet'])
    expect(sectionsFor(['operator', 'member']).map((s) => s.path)).toEqual(['/operator', '/wallet'])
  })

  it('[FE_9_1] opens no section to a user without roles, or with roles it does not know', () => {
    expect(sectionsFor([])).toEqual([])
    expect(sectionsFor(['unknown'])).toEqual([])
  })
})
