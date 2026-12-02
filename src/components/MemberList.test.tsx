import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ApiError, NetworkError } from '../api/errors.ts'
import type { Collection, Member, Page } from '../api/types.ts'
import { MemberList } from './MemberList.tsx'

function member(id: string, name: string, balances: number[] = [0]): Member {
  return {
    id,
    name,
    email: `${id}@example.com`,
    wallets: balances.map((balance, i) => ({ id: `${id}-w${i}`, memberId: id, balance })),
  }
}

function collection(
  items: Member[],
  { total = items.length, number = 1, last = 1 } = {},
): Collection<Member> {
  const page = (n: number): Page => ({ number: n, size: 2 })
  return {
    items,
    total,
    pages: {
      first: page(1),
      prev: number > 1 ? page(number - 1) : null,
      next: number < last ? page(number + 1) : null,
      last: page(last),
    },
  }
}

describe('MemberList', () => {
  it('shows that members are loading while the request is pending', () => {
    render(<MemberList listMembers={() => new Promise(() => {})} />)

    expect(screen.getByText('Loading members…')).toBeInTheDocument()
  })

  it('shows one row per member with their name, email, and points', async () => {
    const listMembers = () =>
      Promise.resolve(
        collection([member('ada', 'Ada Lovelace', [120]), member('alan', 'Alan Turing', [5, 10])]),
      )
    render(<MemberList listMembers={listMembers} />)

    const rows = await screen.findAllByRole('row')
    expect(rows.slice(1).map((row) => within(row).getAllByRole('cell').map((c) => c.textContent))).toEqual([
      ['Ada Lovelace', 'ada@example.com', '120'],
      ['Alan Turing', 'alan@example.com', '15'],
    ])
  })

  it('shows an empty state when there are no members', async () => {
    render(<MemberList listMembers={() => Promise.resolve(collection([]))} />)

    expect(await screen.findByText('No members yet.')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('shows an error when the API cannot be reached', async () => {
    render(<MemberList listMembers={() => Promise.reject(new NetworkError())} />)

    expect(
      await screen.findByText('Could not load members: the API could not be reached.'),
    ).toBeInTheDocument()
  })

  it('shows an error when the API answers with an error', async () => {
    const error = new ApiError(500, [
      { status: 500, code: 'internal_server_error', title: 'Internal Server Error' },
    ])
    render(<MemberList listMembers={() => Promise.reject(error)} />)

    expect(
      await screen.findByText('Could not load members: the API answered 500.'),
    ).toBeInTheDocument()
  })

  it('shows the page and the total from the API', async () => {
    render(
      <MemberList
        listMembers={() => Promise.resolve(collection([member('ada', 'Ada')], { total: 5, last: 3 }))}
      />,
    )

    expect(await screen.findByText('Page 1 of 3 · 5 members')).toBeInTheDocument()
  })

  it('moves to the next and previous pages from the API links', async () => {
    const user = userEvent.setup()
    const listMembers = vi.fn((page?: Page) =>
      Promise.resolve(
        page?.number === 2
          ? collection([member('alan', 'Alan Turing')], { total: 3, number: 2, last: 2 })
          : collection([member('ada', 'Ada Lovelace')], { total: 3, number: 1, last: 2 }),
      ),
    )
    render(<MemberList listMembers={listMembers} />)

    expect(await screen.findByText('Ada Lovelace')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: 'Next' }))

    expect(await screen.findByText('Alan Turing')).toBeInTheDocument()
    expect(listMembers).toHaveBeenLastCalledWith({ number: 2, size: 2 })
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: 'Previous' }))

    expect(await screen.findByText('Ada Lovelace')).toBeInTheDocument()
    expect(listMembers).toHaveBeenLastCalledWith({ number: 1, size: 2 })
  })
})
