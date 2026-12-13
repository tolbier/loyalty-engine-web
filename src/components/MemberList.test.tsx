import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { type ComponentProps, useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { ApiError, NetworkError } from '../api/errors.ts'
import type { Collection, Member, Page } from '../api/types.ts'
import { renderWithQueries } from '../test/renderWithQueries.tsx'
import { MemberList } from './MemberList.tsx'

function member(id: string, name: string, balances: number[] = [0]): Member {
  return {
    id,
    name,
    email: `${id}@example.com`,
    wallets: balances.map((balance, i) => ({
      id: `${id}-w${i}`,
      memberId: id,
      accounts: [{ currency: 'ACME', balance }],
    })),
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

/** Keeps the page in state, as App does, so navigation can be exercised. */
function PagedMemberList(props: Omit<ComponentProps<typeof MemberList>, 'page' | 'onPageChange'>) {
  const [page, setPage] = useState<Page | undefined>(undefined)
  return <MemberList {...props} page={page} onPageChange={setPage} />
}

const topNav = () => within(screen.getByRole('navigation', { name: 'Members pages, top' }))

describe('MemberList', () => {
  it('[FE_1_5] shows that members are loading while the request is pending', () => {
    renderWithQueries(<PagedMemberList onSelect={() => {}} listMembers={() => new Promise(() => {})} />)

    expect(screen.getByText('Loading members…')).toBeInTheDocument()
  })

  it('[FE_1_5] shows an error when the API answers with an error', async () => {
    const error = new ApiError(500, [
      { status: 500, code: 'internal_server_error', title: 'Internal Server Error' },
    ])
    renderWithQueries(<PagedMemberList onSelect={() => {}} listMembers={() => Promise.reject(error)} />)

    expect(await screen.findByText('Could not load members: the API answered 500.')).toBeInTheDocument()
  })

  it('[FE_2_7] shows one row per member with their name, email, and points', async () => {
    const listMembers = () =>
      Promise.resolve(
        collection([member('ada', 'Ada Lovelace', [120]), member('alan', 'Alan Turing', [5, 10])]),
      )
    renderWithQueries(<PagedMemberList onSelect={() => {}} listMembers={listMembers} />)

    const rows = await screen.findAllByRole('row')
    expect(
      rows.slice(1).map((row) =>
        within(row)
          .getAllByRole('cell')
          .map((c) => c.textContent),
      ),
    ).toEqual([
      ['Ada Lovelace', 'ada@example.com', '120 ACME'],
      ['Alan Turing', 'alan@example.com', '15 ACME'],
    ])
  })

  it('[FE_3_5] shows an empty state when there are no members', async () => {
    renderWithQueries(
      <PagedMemberList onSelect={() => {}} listMembers={() => Promise.resolve(collection([]))} />,
    )

    expect(await screen.findByText('No members yet.')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('[FE_3_5] shows an error when the API cannot be reached', async () => {
    renderWithQueries(
      <PagedMemberList onSelect={() => {}} listMembers={() => Promise.reject(new NetworkError())} />,
    )

    expect(
      await screen.findByText('Could not load members: the API could not be reached.'),
    ).toBeInTheDocument()
  })

  it('[FE_7_12] shows the page and the total from the API', async () => {
    renderWithQueries(
      <PagedMemberList
        onSelect={() => {}}
        listMembers={() => Promise.resolve(collection([member('ada', 'Ada')], { total: 5, last: 3 }))}
      />,
    )

    expect(await screen.findAllByText('of 3')).toHaveLength(2)
    expect(screen.getAllByText('5 members')).toHaveLength(2)
    expect(
      screen.getAllByRole('spinbutton', { name: 'Page' }).map((field) => (field as HTMLInputElement).value),
    ).toEqual(['1', '1'])
  })

  it('[FE_7_12] moves to the next and previous pages from the API links', async () => {
    const user = userEvent.setup()
    const listMembers = vi.fn((page?: Page) =>
      Promise.resolve(
        page?.number === 2
          ? collection([member('alan', 'Alan Turing')], { total: 3, number: 2, last: 2 })
          : collection([member('ada', 'Ada Lovelace')], { total: 3, number: 1, last: 2 }),
      ),
    )
    renderWithQueries(<PagedMemberList onSelect={() => {}} listMembers={listMembers} />)

    expect(await screen.findByText('Ada Lovelace')).toBeInTheDocument()
    expect(topNav().getByRole('button', { name: 'Previous page' })).toBeDisabled()

    await user.click(topNav().getByRole('button', { name: 'Next page' }))

    expect(await screen.findByText('Alan Turing')).toBeInTheDocument()
    expect(listMembers).toHaveBeenLastCalledWith({ number: 2, size: 2 })
    expect(topNav().getByRole('button', { name: 'Next page' })).toBeDisabled()

    await user.click(topNav().getByRole('button', { name: 'Previous page' }))

    expect(await screen.findByText('Ada Lovelace')).toBeInTheDocument()
    expect(listMembers).toHaveBeenLastCalledWith({ number: 1, size: 2 })
  })
})

describe('MemberList selection', () => {
  it('[FE_1_6] selects a member by their name', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    renderWithQueries(
      <PagedMemberList
        onSelect={onSelect}
        listMembers={() => Promise.resolve(collection([member('ada', 'Ada Lovelace')]))}
      />,
    )

    await user.click(await screen.findByRole('button', { name: 'Ada Lovelace' }))

    expect(onSelect).toHaveBeenCalledWith('ada')
  })
})

describe('MemberList page navigation placement', () => {
  it('[FE_1_6] shows the page navigation both before and after the table', async () => {
    renderWithQueries(
      <PagedMemberList
        onSelect={() => {}}
        listMembers={() => Promise.resolve(collection([member('ada', 'Ada')], { total: 5, last: 3 }))}
      />,
    )

    const table = await screen.findByRole('table')
    const top = screen.getByRole('navigation', { name: 'Members pages, top' })
    const bottom = screen.getByRole('navigation', { name: 'Members pages, bottom' })

    expect(top.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(bottom.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy()
  })
})

describe('MemberList pages beyond the expected', () => {
  it('[FE_1_8] offers the first page when a page beyond the last comes back empty', async () => {
    const user = userEvent.setup()
    const onPageChange = vi.fn()
    const beyondLast: Collection<Member> = {
      items: [],
      total: 3,
      pages: {
        first: { number: 1, size: 2 },
        prev: { number: 2, size: 2 },
        next: null,
        last: { number: 2, size: 2 },
      },
    }
    renderWithQueries(
      <MemberList
        listMembers={() => Promise.resolve(beyondLast)}
        page={{ number: 5, size: 2 }}
        onPageChange={onPageChange}
        onSelect={() => {}}
      />,
    )

    expect(await screen.findByText('This page has no members.')).toBeInTheDocument()
    expect(screen.queryByText('No members yet.')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Go to the first page' }))

    expect(onPageChange).toHaveBeenCalledWith({ number: 1, size: 2 })
  })

  it('[FE_7_10] shows the page text once on a single page', async () => {
    renderWithQueries(
      <PagedMemberList
        onSelect={() => {}}
        listMembers={() => Promise.resolve(collection([member('ada', 'Ada')]))}
      />,
    )

    expect(await screen.findAllByText('Page 1 of 1 · 1 member')).toHaveLength(1)
  })

  it('[FE_7_12] moves to the next page from the navigation below the table', async () => {
    const user = userEvent.setup()
    const listMembers = vi.fn((page?: Page) =>
      Promise.resolve(
        page?.number === 2
          ? collection([member('alan', 'Alan Turing')], { total: 2, number: 2, last: 2 })
          : collection([member('ada', 'Ada Lovelace')], { total: 2, number: 1, last: 2 }),
      ),
    )
    renderWithQueries(<PagedMemberList onSelect={() => {}} listMembers={listMembers} />)
    await screen.findByText('Ada Lovelace')

    const bottom = within(screen.getByRole('navigation', { name: 'Members pages, bottom' }))
    await user.click(bottom.getByRole('button', { name: 'Next page' }))

    expect(await screen.findByText('Alan Turing')).toBeInTheDocument()
  })
})
