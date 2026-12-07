import { describe, expect, it } from 'vitest'
import { sectionsFor } from './access.ts'

describe('sectionsFor', () => {
  it('opens the Partner section to partner users only, and the Operator section to operators', () => {
    expect(sectionsFor(['partner_user']).map((s) => s.path)).toEqual(['/partner'])
    expect(sectionsFor(['operator']).map((s) => s.path)).toEqual(['/operator'])
  })

  it('opens no section to a user without roles, or with roles it does not know', () => {
    expect(sectionsFor([])).toEqual([])
    expect(sectionsFor(['member', 'unknown'])).toEqual([])
  })
})
