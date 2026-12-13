import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Page } from '../api/types.ts'
import { Pagination } from './Pagination.tsx'

const page = (number: number): Page => ({ number, size: 2 })

function renderPagination({
  prev = null as Page | null,
  next = null as Page | null,
  last = page(1) as Page | null,
  total = 1,
} = {}) {
  const onPage = vi.fn()
  render(
    <Pagination
      label="Members pages"
      pages={{ first: page(1), prev, next, last }}
      total={total}
      noun={['member', 'members']}
      onPage={onPage}
    />,
  )
  return { onPage }
}

describe('Pagination', () => {
  const middle = { prev: page(1), next: page(3), last: page(3), total: 5 }

  it('[FE_1_8] uses the singular for one entry', () => {
    renderPagination({ total: 1 })

    expect(screen.getByText('Page 1 of 1 · 1 member')).toBeInTheDocument()
  })

  it('[FE_1_8] shows no page text when the API gives no last link', () => {
    renderPagination({ last: null })

    expect(screen.queryByText(/Page/)).not.toBeInTheDocument()
  })

  it('[FE_7_12] shows a middle page with every button enabled, and its number in a field', () => {
    renderPagination(middle)

    const nav = screen.getByRole('navigation', { name: 'Members pages' })
    expect(nav).toHaveClass('pagination')
    expect(screen.getByRole('spinbutton', { name: 'Page' })).toHaveValue(2)
    // The page reads whole, Page 2 of 3, before Go; the count closes the row, after the buttons.
    expect(nav).toHaveTextContent(/^\|<<Page\s*of 3\s*Go>>\|\s*5 members$/)
    for (const name of ['First page', 'Previous page', 'Next page', 'Last page']) {
      const button = screen.getByRole('button', { name })
      expect(button).toBeEnabled()
      expect(button).toHaveAttribute('title', name)
    }
    expect(screen.getByRole('button', { name: 'First page' })).toHaveTextContent('|<')
    expect(screen.getByRole('button', { name: 'Last page' })).toHaveTextContent('>|')
  })

  it('[FE_7_12] asks for the first, previous, next, and last pages from the links', async () => {
    const user = userEvent.setup()
    const { onPage } = renderPagination(middle)

    for (const name of ['First page', 'Previous page', 'Next page', 'Last page']) {
      await user.click(screen.getByRole('button', { name }))
    }

    expect(onPage.mock.calls).toEqual([[page(1)], [page(1)], [page(3)], [page(3)]])
  })

  it('[FE_7_12] disables the first and previous buttons on the first page, and the next and last on the last', () => {
    renderPagination({ next: page(2), last: page(2), total: 3 })
    expect(screen.getByRole('button', { name: 'First page' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Next page' })).toBeEnabled()
    cleanup()

    renderPagination({ prev: page(1), last: page(2), total: 3 })
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Last page' })).toBeDisabled()
  })

  it('[FE_7_12] goes to the page typed, on Enter or on leaving the field, at the size of the pages', async () => {
    const user = userEvent.setup()
    const { onPage } = renderPagination({ next: page(2), last: page(6), total: 12 })
    const field = screen.getByRole('spinbutton', { name: 'Page' })

    await user.clear(field)
    await user.type(field, '5{Enter}')
    expect(onPage).toHaveBeenLastCalledWith(page(5))

    await user.clear(field)
    await user.type(field, '4')
    await user.tab()
    expect(onPage).toHaveBeenLastCalledWith(page(4))
  })

  it('[FE_7_12] goes to the page typed with the Go button, enabled only for another valid page', async () => {
    const user = userEvent.setup()
    const { onPage } = renderPagination({ next: page(2), last: page(6), total: 12 })
    const field = screen.getByRole('spinbutton', { name: 'Page' })
    const go = screen.getByRole('button', { name: 'Go to the page' })
    expect(go).toBeDisabled()

    await user.clear(field)
    await user.type(field, '9')
    expect(go).toBeDisabled()

    await user.clear(field)
    await user.type(field, '5')
    await user.click(go)
    expect(onPage).toHaveBeenLastCalledWith(page(5))
    expect(onPage).toHaveBeenCalledTimes(1)
  })

  it('[FE_7_12] restores the current page for a number out of range, or for the current one, without asking', async () => {
    const user = userEvent.setup()
    const { onPage } = renderPagination({ next: page(2), last: page(6), total: 12 })
    const field = screen.getByRole('spinbutton', { name: 'Page' })

    await user.clear(field)
    await user.type(field, '9{Enter}')
    expect(field).toHaveValue(1)
    await user.clear(field)
    await user.tab()
    expect(field).toHaveValue(1)
    await user.clear(field)
    await user.type(field, '1{Enter}')

    expect(onPage).not.toHaveBeenCalled()
  })

  it('[FE_7_12] shows no buttons on a single page, only its text', () => {
    renderPagination()

    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument()
    expect(screen.getByText('Page 1 of 1 · 1 member')).toBeInTheDocument()
  })

  it('[FE_8_21] goes to each page its arrows step to, in Chrome and Firefox, without Enter, but not to a number being typed', async () => {
    const user = userEvent.setup()
    const { onPage } = renderPagination({ next: page(2), last: page(6), total: 12 })
    const field = screen.getByRole('spinbutton', { name: 'Page' })

    // Chrome's arrows change the value with no input type, unlike typing.
    fireEvent.change(field, { target: { value: '2' } })
    expect(onPage).toHaveBeenLastCalledWith(page(2))

    // Firefox's arrows replace the value.
    fireEvent.input(field, { target: { value: '3' }, inputType: 'insertReplacementText' })
    expect(onPage).toHaveBeenLastCalledWith(page(3))

    await user.clear(field)
    await user.type(field, '4')
    expect(onPage).toHaveBeenCalledTimes(2)
  })
})
