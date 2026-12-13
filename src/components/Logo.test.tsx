import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Logo } from './Logo.tsx'

describe('Logo', () => {
  it('[FE_7_1] is an image named after the app, drawn with the theme colors', () => {
    render(<Logo />)

    const logo = screen.getByRole('img', { name: 'Loyalty Engine' })
    expect(logo.tagName.toLowerCase()).toBe('svg')
    expect(logo.innerHTML).toContain('var(--color-accent)')
    expect(logo.innerHTML).not.toMatch(/#[0-9a-f]{3,6}/i)
  })
})
