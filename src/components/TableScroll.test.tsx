import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { TableScroll } from './TableScroll.tsx'

describe('TableScroll', () => {
  it('[FE_7_4] holds a table in a named region the keyboard can focus and scroll', () => {
    render(
      <TableScroll label="Members">
        <table aria-label="Members" />
      </TableScroll>,
    )

    const region = screen.getByRole('region', { name: 'Members table' })
    expect(region).toHaveClass('table-scroll')
    expect(region).toHaveAttribute('tabindex', '0')
    expect(region).toContainElement(screen.getByRole('table', { name: 'Members' }))
  })
})
