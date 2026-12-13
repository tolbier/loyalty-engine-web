import { beforeEach, describe, expect, it } from 'vitest'
import { applyThemePreference, readThemePreference } from './theme.ts'

describe('theme preference', () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.removeAttribute('data-theme')
  })

  it('[FE_7_1] follows the system until the user chooses a theme', () => {
    expect(readThemePreference(localStorage)).toBe('system')
  })

  it('[FE_7_1] forces the chosen theme on the document and remembers it', () => {
    applyThemePreference('dark', document.documentElement, localStorage)

    expect(document.documentElement).toHaveAttribute('data-theme', 'dark')
    expect(readThemePreference(localStorage)).toBe('dark')
  })

  it('[FE_7_1] goes back to the system preference, forgetting the choice', () => {
    applyThemePreference('light', document.documentElement, localStorage)
    applyThemePreference('system', document.documentElement, localStorage)

    expect(document.documentElement).not.toHaveAttribute('data-theme')
    expect(readThemePreference(localStorage)).toBe('system')
  })

  it('[FE_7_1] ignores a stored value it does not know', () => {
    localStorage.setItem('theme', 'sepia')

    expect(readThemePreference(localStorage)).toBe('system')
  })
})
