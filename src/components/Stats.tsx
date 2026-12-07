import type { ReactNode } from 'react'
import { formatNumber } from './numbers.ts'

/** A figure to show on a card, such as a count of members, with an optional action below it. */
export type Stat = { label: string; value: number; action?: ReactNode }

type Props = {
  label: string
  items: Stat[]
}

/** The figures of a summary as a named list of cards, each with its label above its value (D25). */
export function Stats({ label, items }: Props) {
  return (
    <ul className="stats" aria-label={label}>
      {items.map((item) => (
        <li key={item.label} className="stat">
          <span className="stat__label">{item.label}</span>
          <span className="stat__value">{formatNumber(item.value)}</span>
          {item.action}
        </li>
      ))}
    </ul>
  )
}
