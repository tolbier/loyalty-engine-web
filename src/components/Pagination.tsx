import type { Collection, Page } from '../api/types.ts'

type Props = {
  label: string
  pages: Collection<unknown>['pages']
  total: number
  noun: [singular: string, plural: string]
  onPage: (page: Page) => void
}

/** Previous and next buttons, and the current page, from a collection's links. */
export function Pagination({ label, pages, total, noun, onPage }: Props) {
  const current = pages.prev ? pages.prev.number + 1 : 1

  return (
    <nav aria-label={label} className="pagination">
      <button type="button" disabled={!pages.prev} onClick={() => pages.prev && onPage(pages.prev)}>
        Previous
      </button>
      {pages.last && (
        <span>
          {' '}
          Page {current} of {pages.last.number} · {total} {total === 1 ? noun[0] : noun[1]}{' '}
        </span>
      )}
      <button type="button" disabled={!pages.next} onClick={() => pages.next && onPage(pages.next)}>
        Next
      </button>
    </nav>
  )
}
