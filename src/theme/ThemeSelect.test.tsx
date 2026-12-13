import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { ThemeSelect } from './ThemeSelect.tsx'

describe('ThemeSelect', () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.removeAttribute('data-theme')
  })

  it('[FE_7_1] starts on the system theme and lets the user force light or dark', async () => {
    const user = userEvent.setup()
    render(<ThemeSelect />)

    const select = screen.getByRole('combobox', { name: 'Theme' })
    expect(select).toHaveValue('system')

    await user.selectOptions(select, 'Dark')
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark')

    await user.selectOptions(select, 'System')
    expect(document.documentElement).not.toHaveAttribute('data-theme')
  })

  it('[FE_7_1] shows the theme the user chose before', () => {
    localStorage.setItem('theme', 'light')
    render(<ThemeSelect />)

    expect(screen.getByRole('combobox', { name: 'Theme' })).toHaveValue('light')
  })
})
