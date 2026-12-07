import { render, screen } from '@testing-library/react'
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
  it('shows a middle page with both buttons enabled', () => {
    renderPagination({ prev: page(1), next: page(3), last: page(3), total: 5 })

    expect(screen.getByRole('navigation', { name: 'Members pages' })).toHaveTextContent(
      'Page 2 of 3 · 5 members',
    )
    expect(screen.getByRole('button', { name: 'Previous' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled()
  })

  it('asks for the previous and next pages from the links', async () => {
    const user = userEvent.setup()
    const { onPage } = renderPagination({ prev: page(1), next: page(3), last: page(3), total: 5 })

    await user.click(screen.getByRole('button', { name: 'Previous' }))
    await user.click(screen.getByRole('button', { name: 'Next' }))

    expect(onPage.mock.calls).toEqual([[page(1)], [page(3)]])
  })

  it('uses the singular for one entry', () => {
    renderPagination({ total: 1 })

    expect(screen.getByText('Page 1 of 1 · 1 member')).toBeInTheDocument()
  })

  it('shows no page text when the API gives no last link', () => {
    renderPagination({ last: null })

    expect(screen.queryByText(/Page/)).not.toBeInTheDocument()
  })

  it('lays out its buttons and page text as pagination', () => {
    renderPagination({})

    expect(screen.getByRole('navigation')).toHaveClass('pagination')
  })

  it('shows no buttons on a single page, only its text', () => {
    renderPagination()

    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(screen.getByText('Page 1 of 1 · 1 member')).toBeInTheDocument()
  })
})
