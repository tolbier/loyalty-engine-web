import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

// The tokens of each palette, read from the stylesheet the app loads; Vitest
// runs from the project's root.
const css = readFileSync(resolve(process.cwd(), 'src/styles/tokens.css'), 'utf8')

function block(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`)
  if (start < 0) throw new Error(`no ${selector} block`)
  const body = css.slice(start, css.indexOf('}', start))
  return Object.fromEntries([...body.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]))
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi! + 0.05) / (lo! + 0.05)
}

// Text and the background it sits on, which WCAG AA needs at 4.5:1.
const textPairs = [
  ['color-text', 'color-bg'],
  ['color-text', 'color-surface'],
  ['color-text-muted', 'color-bg'],
  ['color-text-muted', 'color-surface'],
  ['color-accent', 'color-bg'],
  ['color-accent', 'color-surface'],
  ['color-on-accent', 'color-accent'],
  ['color-danger', 'color-bg'],
  ['color-danger', 'color-surface'],
  ['color-success', 'color-bg'],
  ['color-success', 'color-surface'],
  ['color-on-danger', 'color-danger'],
] as const

const palettes = {
  light: block(':root'),
  dark: block(':root[data-theme="dark"]'),
}

describe('design tokens', () => {
  for (const [name, palette] of Object.entries(palettes)) {
    it.each(textPairs)(`[FE_7_1] meets WCAG AA in the ${name} palette: %s on %s`, (text, background) => {
      expect(contrast(palette[text]!, palette[background]!)).toBeGreaterThanOrEqual(4.5)
    })

    it(`[FE_7_1] gives the focus ring 3:1 against the background in the ${name} palette`, () => {
      expect(contrast(palette['color-focus']!, palette['color-bg']!)).toBeGreaterThanOrEqual(3)
    })

    it.each(['color-bg', 'color-surface'] as const)(
      `[FE_7_3] gives the fields' border 3:1 against %s in the ${name} palette`,
      (background) => {
        expect(contrast(palette['color-field-border']!, palette[background]!)).toBeGreaterThanOrEqual(3)
      },
    )
  }

  it('[FE_7_1] uses the dark palette for the system preference unless the user forces light', () => {
    expect(block(':root:not([data-theme="light"])')).toEqual(palettes.dark)
  })
})
