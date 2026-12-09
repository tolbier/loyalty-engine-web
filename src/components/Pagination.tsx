import { type ChangeEvent, type KeyboardEvent, useEffect, useId, useRef, useState } from 'react'
import type { Collection, Page } from '../api/types.ts'

type Props = {
  label: string
  pages: Collection<unknown>['pages']
  total: number
  noun: [singular: string, plural: string]
  onPage: (page: Page) => void
}

type Step = { name: string; symbol: string; page: Page | null }

/**
 * Every paginated list's navigation, from a collection's links (D25): first,
 * previous, next, and last buttons, named for screen readers, and the current
 * page's number in a field whose arrows, Enter, or *Go* go to its page. A
 * single page shows only its text.
 */
export function Pagination({ label, pages, total, noun, onPage }: Props) {
  const current = pages.prev ? pages.prev.number + 1 : 1
  const several = pages.prev !== null || pages.next !== null
  const count = `${total} ${total === 1 ? noun[0] : noun[1]}`

  const button = ({ name, symbol, page }: Step) => (
    <button
      type="button"
      aria-label={name}
      title={name}
      disabled={!page}
      onClick={() => page && onPage(page)}
    >
      {symbol}
    </button>
  )

  if (!several) {
    return (
      <nav aria-label={label} className="pagination">
        {pages.last && (
          <span>
            Page {current} of {pages.last.number} · {count}
          </span>
        )}
      </nav>
    )
  }

  return (
    <nav aria-label={label} className="pagination">
      {button({ name: 'First page', symbol: '|<', page: pages.prev && pages.first })}
      {button({ name: 'Previous page', symbol: '<', page: pages.prev })}
      {pages.last && <PageField current={current} last={pages.last} onPage={onPage} />}
      {button({ name: 'Next page', symbol: '>', page: pages.next })}
      {button({ name: 'Last page', symbol: '>|', page: pages.next && pages.last })}
      <span className="pagination__count">{count}</span>
    </nav>
  )
}

type PageFieldProps = { current: number; last: Page; onPage: (page: Page) => void }

/**
 * The current page's number. Its arrows go to the page they step to at once;
 * a number typed goes on Enter, on leaving the field, or with *Go*, from 1 to
 * the last, and any other restores the current one.
 */
function PageField({ current, last, onPage }: PageFieldProps) {
  const id = useId()
  const [text, setText] = useState(String(current))
  // The page last asked for, so leaving the field and then Go ask once.
  const sent = useRef<number | null>(null)
  useEffect(() => {
    setText(String(current))
    sent.current = null
  }, [current])

  const target = (value: string) => {
    const number = Number(value)
    const valid = value !== '' && Number.isInteger(number) && number >= 1 && number <= last.number
    return valid && number !== current && number !== sent.current ? number : null
  }

  const go = (value = text) => {
    const number = target(value)
    if (number !== null) {
      sent.current = number
      onPage({ number, size: last.size })
    } else if (sent.current === null) {
      setText(String(current))
    }
  }

  const change = (event: ChangeEvent<HTMLInputElement>) => {
    const { value } = event.target
    setText(value)
    // The arrows and the arrow keys step with no input type in Chrome, and
    // with insertReplacementText in Firefox; typing gives another type.
    const { inputType } = event.nativeEvent as InputEvent
    const stepped = !inputType || inputType === 'insertReplacementText'
    if (stepped) go(value)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') go()
  }

  return (
    <span className="pagination__page">
      <label htmlFor={id}>Page</label>
      <input
        id={id}
        type="number"
        min={1}
        max={last.number}
        value={text}
        onChange={change}
        onBlur={() => go()}
        onKeyDown={onKeyDown}
      />
      <span>of {last.number}</span>
      <button
        type="button"
        aria-label="Go to the page"
        title="Go to the page"
        disabled={target(text) === null}
        onClick={() => go()}
      >
        Go
      </button>
    </span>
  )
}
