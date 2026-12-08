import type { ReactNode } from 'react'

type Props = {
  side: ReactNode
  children: ReactNode
}

/**
 * A page's layout (D25): the page itself in the body, its widgets, such as
 * forms, cards, and short tables, in a side column, and no column without
 * widgets. The column comes first, so on a narrow screen it sits above the
 * body, and the layout's grid puts it on the right when there is room.
 */
export function PageLayout({ side, children }: Props) {
  if (side === null || side === undefined || side === false) return <>{children}</>

  return (
    <div className="page">
      <div className="page__side">{side}</div>
      <div className="page__body">{children}</div>
    </div>
  )
}
