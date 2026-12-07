import type { ReactNode } from 'react'

type Props = {
  side: ReactNode
  children: ReactNode
}

/**
 * A page's layout (D25): the page itself in the body, its widgets, such as
 * forms, cards, and short tables, in a side column after it, and no column
 * without widgets.
 */
export function PageLayout({ side, children }: Props) {
  if (side === null || side === undefined || side === false) return <>{children}</>

  return (
    <div className="page">
      <div className="page__body">{children}</div>
      <div className="page__side">{side}</div>
    </div>
  )
}
