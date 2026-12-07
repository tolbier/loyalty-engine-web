/** The theme the user chose, or `system` to follow the system's preference (D25). */
export type ThemePreference = 'system' | 'light' | 'dark'

export const THEME_PREFERENCES: readonly ThemePreference[] = ['system', 'light', 'dark']

// The key index.html reads too, so a forced theme applies before the first paint.
const STORAGE_KEY = 'theme'

function isForcedTheme(value: string | null): value is 'light' | 'dark' {
  return value === 'light' || value === 'dark'
}

/** The stored preference, or `system` when there is none or it is unknown. */
export function readThemePreference(storage: Storage): ThemePreference {
  const stored = storage.getItem(STORAGE_KEY)
  return isForcedTheme(stored) ? stored : 'system'
}

/**
 * Forces a light or dark theme with `data-theme` on the root element and
 * remembers it, or removes both to follow the system again.
 */
export function applyThemePreference(preference: ThemePreference, root: HTMLElement, storage: Storage): void {
  if (preference === 'system') {
    root.removeAttribute('data-theme')
    storage.removeItem(STORAGE_KEY)
  } else {
    root.setAttribute('data-theme', preference)
    storage.setItem(STORAGE_KEY, preference)
  }
}
