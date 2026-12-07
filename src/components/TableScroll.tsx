import type { ReactNode } from 'react'

type Props = {
  label: string
  children: ReactNode
}

/**
 * Holds a table that may be wider than a small screen: the region scrolls
 * sideways, and the keyboard can focus it to scroll (D25). The region takes
 * the table's name, as *Members table*.
 */
export function TableScroll({ label, children }: Props) {
  return (
    // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrollable region must be focusable to scroll by keyboard.
    <section className="table-scroll" aria-label={`${label} table`} tabIndex={0}>
      {children}
    </section>
  )
}
