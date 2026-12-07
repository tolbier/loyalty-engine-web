import axe from 'axe-core'

/**
 * The accessibility rules axe finds broken in an element, as "rule: help (n)"
 * lines. jsdom computes no styles, so the contrast rule stays off; the tokens'
 * test checks the contrast instead.
 */
export async function axeViolations(element: Element): Promise<string[]> {
  const results = await axe.run(element, { rules: { 'color-contrast': { enabled: false } } })
  return results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`)
}
