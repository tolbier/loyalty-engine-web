import { useId, useState } from 'react'
import {
  applyThemePreference,
  readThemePreference,
  THEME_PREFERENCES,
  type ThemePreference,
} from './theme.ts'

const labels: Record<ThemePreference, string> = { system: 'System', light: 'Light', dark: 'Dark' }

/** Lets the user follow the system's theme or force a light or dark one (D25). */
export function ThemeSelect() {
  const id = useId()
  const [preference, setPreference] = useState(() => readThemePreference(localStorage))

  function choose(next: ThemePreference) {
    applyThemePreference(next, document.documentElement, localStorage)
    setPreference(next)
  }

  return (
    <p className="theme-select">
      <label htmlFor={id}>Theme</label>{' '}
      <select id={id} value={preference} onChange={(e) => choose(e.target.value as ThemePreference)}>
        {THEME_PREFERENCES.map((value) => (
          <option key={value} value={value}>
            {labels[value]}
          </option>
        ))}
      </select>
    </p>
  )
}
