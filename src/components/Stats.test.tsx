import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { statsOf } from '../test/stats.ts'
import { Stats } from './Stats.tsx'

describe('Stats', () => {
  it('[FE_7_5] shows each figure as a card with its label and value', () => {
    render(
      <Stats
        label="Totals"
        items={[
          { label: 'Partners', value: 2 },
          { label: 'Members', value: 1 },
        ]}
      />,
    )

    const list = screen.getByRole('list', { name: 'Totals' })
    expect(list).toHaveClass('stats')
    expect(statsOf(list)).toEqual([
      ['Partners', '2'],
      ['Members', '1'],
    ])
  })
})
