import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { NetworkError } from '../api/errors.ts'
import type { Collection, Member, Page } from '../api/types.ts'
import { renderWithQueries } from '../test/renderWithQueries.tsx'
import { Dashboard } from './Dashboard.tsx'

const member = (n: number): Member => ({
  id: `m-${n}`,
  name: `Member ${n}`,
  email: `m${n}@example.com`,
  wallets: [],
})

/** Members 1..total, in the API's order of insertion, a page at a time. */
function membersApi(total: number) {
  return vi.fn((page?: Page): Promise<Collection<Member>> => {
    const size = page?.size ?? 20
    const number = page?.number ?? 1
    const lastNumber = Math.max(1, Math.ceil(total / size))
    const start = (number - 1) * size
    const items = Array.from({ length: Math.max(0, Math.min(size, total - start)) }, (_, i) =>
      member(start + i + 1),
    )
    const at = (n: number) => ({ number: n, size })
    return Promise.resolve({
      items,
      total,
      pages: {
        first: at(1),
        prev: number > 1 ? at(number - 1) : null,
        next: number < lastNumber ? at(number + 1) : null,
        last: at(lastNumber),
      },
    })
  })
}

function setup(listMembers: (page?: Page) => Promise<Collection<Member>>) {
  const user = userEvent.setup()
  const onSelect = vi.fn()
  renderWithQueries(<Dashboard listMembers={listMembers} onSelect={onSelect} />)
  return { user, onSelect }
}

describe('Dashboard', () => {
  it('shows the number of members and the latest ones, newest first', async () => {
    const listMembers = membersApi(12)
    setup(listMembers)

    expect(await screen.findByText('12 members')).toBeInTheDocument()
    const latest = await screen.findByRole('list', { name: 'Latest members' })
    expect(
      within(latest)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['Member 12', 'Member 11', 'Member 10', 'Member 9', 'Member 8'])
    expect(listMembers).toHaveBeenLastCalledWith({ number: 3, size: 5 })
  })

  it('needs one request when every member fits in the first page', async () => {
    const listMembers = membersApi(1)
    setup(listMembers)

    expect(await screen.findByText('1 member')).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Member 1' })).toBeInTheDocument()
    expect(listMembers).toHaveBeenCalledTimes(1)
  })

  it('says when there are no members yet', async () => {
    setup(membersApi(0))

    expect(await screen.findByText('0 members')).toBeInTheDocument()
    expect(screen.getByText('No members yet.')).toBeInTheDocument()
  })

  it('opens a latest member', async () => {
    const { user, onSelect } = setup(membersApi(3))

    await user.click(await screen.findByRole('button', { name: 'Member 3' }))

    expect(onSelect).toHaveBeenCalledWith('m-3')
  })

  it('shows an error when the overview cannot be loaded', async () => {
    setup(() => Promise.reject(new NetworkError({ cause: new TypeError('offline') })))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not load the overview: the API could not be reached.',
    )
  })
})
