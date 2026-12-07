import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ApiError, NetworkError } from '../api/errors.ts'
import type { Collection, OperatorMember, OperatorPartner, PlatformSummary as Summary } from '../api/types.ts'
import { renderWithQueries } from '../test/renderWithQueries.tsx'
import { statsOf } from '../test/stats.ts'
import { OperatorMemberDetails } from './OperatorMemberDetails.tsx'
import { OperatorMemberList } from './OperatorMemberList.tsx'
import { OperatorPartnerDetails } from './OperatorPartnerDetails.tsx'
import { OperatorPartnerList } from './OperatorPartnerList.tsx'
import { PlatformSummary } from './PlatformSummary.tsx'

const acme: OperatorPartner = {
  id: 'p-1',
  name: 'Acme',
  memberCount: 3,
  programs: [
    { id: 'pr-1', name: 'Acme Points', currency: 'ACME' },
    { id: 'pr-2', name: 'Acme Miles', currency: 'MILES' },
  ],
}

const ada: OperatorMember = {
  id: 'm-1',
  email: 'ada@example.com',
  enrolments: [
    { partnerId: 'p-1', partnerName: 'Acme', customerReference: 'C-1', name: 'Ada' },
    { partnerId: 'p-2', partnerName: 'Globex', customerReference: 'G-7', name: 'Ada L.' },
  ],
  wallets: [
    {
      id: 'w-1',
      memberId: 'm-1',
      accounts: [
        { currency: 'ACME', balance: 120 },
        { currency: 'GLOB', balance: 5 },
      ],
    },
  ],
}

const pageOf = <T,>(items: T[], next = false): Collection<T> => ({
  items,
  total: next ? 40 : items.length,
  pages: {
    first: { number: 1, size: 20 },
    prev: null,
    next: next ? { number: 2, size: 20 } : null,
    last: { number: next ? 2 : 1, size: 20 },
  },
})

const rowsOf = (table: HTMLElement) =>
  within(table)
    .getAllByRole('row')
    .slice(1)
    .map((row) =>
      within(row)
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    )

describe('OperatorPartnerList', () => {
  it('lists every partner with its programs and members, and opens one', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    renderWithQueries(
      <OperatorPartnerList
        listAllPartners={() => Promise.resolve(pageOf([acme]))}
        page={undefined}
        onPageChange={vi.fn()}
        onSelect={onSelect}
      />,
    )

    const table = await screen.findByRole('table', { name: 'Partners' })
    expect(rowsOf(table)).toEqual([['Acme', 'Acme Points (ACME), Acme Miles (MILES)', '3']])
    expect(screen.getByRole('region', { name: 'Partners table' })).toContainElement(table)
    await user.click(within(table).getByRole('button', { name: 'Acme' }))
    expect(onSelect).toHaveBeenCalledWith('p-1')
  })

  it('asks for the next page', async () => {
    const user = userEvent.setup()
    const onPageChange = vi.fn()
    renderWithQueries(
      <OperatorPartnerList
        listAllPartners={() => Promise.resolve(pageOf([acme], true))}
        page={undefined}
        onPageChange={onPageChange}
        onSelect={vi.fn()}
      />,
    )

    await user.click((await screen.findAllByRole('button', { name: 'Next' }))[0]!)
    expect(onPageChange).toHaveBeenCalledWith({ number: 2, size: 20 })
  })

  it('shows an error when the partners cannot be loaded', async () => {
    renderWithQueries(
      <OperatorPartnerList
        listAllPartners={() => Promise.reject(new NetworkError())}
        page={undefined}
        onPageChange={vi.fn()}
        onSelect={vi.fn()}
      />,
    )

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load partners')
  })
})

describe('OperatorPartnerList when empty', () => {
  it('says when there are no partners yet', async () => {
    renderWithQueries(
      <OperatorPartnerList
        listAllPartners={() => Promise.resolve(pageOf<OperatorPartner>([]))}
        page={undefined}
        onPageChange={vi.fn()}
        onSelect={vi.fn()}
      />,
    )

    expect(await screen.findByText('No partners yet.')).toHaveClass('empty-state')
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })
})

describe('OperatorPartnerDetails', () => {
  it("shows a partner's programs and number of members", async () => {
    renderWithQueries(
      <OperatorPartnerDetails
        partnerId="p-1"
        getAnyPartner={() => Promise.resolve(acme)}
        onBack={vi.fn()}
        onManage={vi.fn()}
        onAuditLog={vi.fn()}
      />,
    )

    expect(await screen.findByRole('heading', { name: 'Acme' })).toBeInTheDocument()
    expect(screen.getByText('3 members')).toBeInTheDocument()
    expect(rowsOf(screen.getByRole('table', { name: 'Programs' }))).toEqual([
      ['Acme Points', 'ACME'],
      ['Acme Miles', 'MILES'],
    ])
  })

  it('says when the partner does not exist', async () => {
    renderWithQueries(
      <OperatorPartnerDetails
        partnerId="p-9"
        getAnyPartner={() =>
          Promise.reject(new ApiError(404, [{ status: 404, code: 'not_found', title: 'Not Found' }]))
        }
        onBack={vi.fn()}
        onManage={vi.fn()}
        onAuditLog={vi.fn()}
      />,
    )

    expect(await screen.findByText('Partner not found.')).toBeInTheDocument()
  })
})

describe('OperatorPartnerDetails, managing', () => {
  it("opens the partner's audit log", async () => {
    const user = userEvent.setup()
    const onAuditLog = vi.fn()
    renderWithQueries(
      <OperatorPartnerDetails
        partnerId="p-1"
        getAnyPartner={() => Promise.resolve(acme)}
        onBack={vi.fn()}
        onManage={vi.fn()}
        onAuditLog={onAuditLog}
      />,
    )

    await user.click(await screen.findByRole('button', { name: 'Audit log' }))
    expect(onAuditLog).toHaveBeenCalledWith('p-1')
  })

  it('lets the operator manage the partner', async () => {
    const user = userEvent.setup()
    const onManage = vi.fn()
    renderWithQueries(
      <OperatorPartnerDetails
        partnerId="p-1"
        getAnyPartner={() => Promise.resolve(acme)}
        onBack={vi.fn()}
        onManage={onManage}
        onAuditLog={vi.fn()}
      />,
    )

    await user.click(await screen.findByRole('button', { name: 'Manage as Acme' }))

    expect(onManage).toHaveBeenCalledWith('p-1')
  })
})

describe('OperatorMemberList', () => {
  it('lists every member with their partners and balances, and opens one', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    renderWithQueries(
      <OperatorMemberList
        listAllMembers={() => Promise.resolve(pageOf([ada]))}
        page={undefined}
        email={undefined}
        onPageChange={vi.fn()}
        onSearch={vi.fn()}
        onSelect={onSelect}
      />,
    )

    const table = await screen.findByRole('table', { name: 'Members' })
    expect(rowsOf(table)).toEqual([['ada@example.com', 'Acme, Globex', '120 ACME, 5 GLOB']])
    await user.click(within(table).getByRole('button', { name: 'ada@example.com' }))
    expect(onSelect).toHaveBeenCalledWith('m-1')
  })
})

describe('OperatorMemberList search', () => {
  it('searches by email, and clears the search with an empty one', async () => {
    const user = userEvent.setup()
    const onSearch = vi.fn()
    renderWithQueries(
      <OperatorMemberList
        listAllMembers={() => Promise.resolve(pageOf([ada]))}
        page={undefined}
        email="ada"
        onPageChange={vi.fn()}
        onSearch={onSearch}
        onSelect={vi.fn()}
      />,
    )

    const search = screen.getByRole('searchbox', { name: 'Email' })
    expect(search).toHaveValue('ada')
    await user.clear(search)
    await user.type(search, ' Grace ')
    await user.click(screen.getByRole('button', { name: 'Search' }))
    expect(onSearch).toHaveBeenLastCalledWith('Grace')

    await user.clear(search)
    await user.click(screen.getByRole('button', { name: 'Search' }))
    expect(onSearch).toHaveBeenLastCalledWith('')
  })

  it('says when no member matches the email', async () => {
    const listAllMembers = vi.fn(() => Promise.resolve(pageOf<OperatorMember>([])))
    renderWithQueries(
      <OperatorMemberList
        listAllMembers={listAllMembers}
        page={undefined}
        email="nobody"
        onPageChange={vi.fn()}
        onSearch={vi.fn()}
        onSelect={vi.fn()}
      />,
    )

    expect(await screen.findByText('No member’s email contains “nobody”.')).toBeInTheDocument()
    expect(listAllMembers).toHaveBeenCalledWith(undefined, 'nobody')
  })
})

describe('OperatorMemberList when empty or failing', () => {
  it('says when there are no members yet', async () => {
    renderWithQueries(
      <OperatorMemberList
        listAllMembers={() => Promise.resolve(pageOf<OperatorMember>([]))}
        page={undefined}
        email={undefined}
        onPageChange={vi.fn()}
        onSearch={vi.fn()}
        onSelect={vi.fn()}
      />,
    )

    expect(await screen.findByText('No members yet.')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('shows an error when the members cannot be loaded', async () => {
    renderWithQueries(
      <OperatorMemberList
        listAllMembers={() => Promise.reject(new NetworkError())}
        page={undefined}
        email={undefined}
        onPageChange={vi.fn()}
        onSearch={vi.fn()}
        onSelect={vi.fn()}
      />,
    )

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load members')
  })
})

describe('OperatorMemberDetails', () => {
  it("shows a member's enrolments and balances, and opens an enrolment's partner", async () => {
    const user = userEvent.setup()
    const onPartner = vi.fn()
    renderWithQueries(
      <OperatorMemberDetails
        memberId="m-1"
        getAnyMember={() => Promise.resolve(ada)}
        onPartner={onPartner}
        onBack={vi.fn()}
      />,
    )

    expect(await screen.findByRole('heading', { name: 'ada@example.com' })).toBeInTheDocument()
    expect(screen.getByText('120 ACME, 5 GLOB')).toBeInTheDocument()
    const enrolments = screen.getByRole('table', { name: 'Enrolments' })
    expect(rowsOf(enrolments)).toEqual([
      ['Acme', 'C-1', 'Ada'],
      ['Globex', 'G-7', 'Ada L.'],
    ])
    await user.click(within(enrolments).getByRole('button', { name: 'Globex' }))
    expect(onPartner).toHaveBeenCalledWith('p-2')
  })

  it("names an enrolment by its partner's id when the API has no name for it, and says when there are no points", async () => {
    renderWithQueries(
      <OperatorMemberDetails
        memberId="m-1"
        getAnyMember={() =>
          Promise.resolve({
            ...ada,
            wallets: [],
            enrolments: [{ partnerId: 'p-9', partnerName: null, customerReference: 'X', name: 'Ada' }],
          })
        }
        onPartner={vi.fn()}
        onBack={vi.fn()}
      />,
    )

    expect(await screen.findByRole('button', { name: 'p-9' })).toBeInTheDocument()
    expect(screen.getByText('No points')).toBeInTheDocument()
  })

  it('shows an error other than not found', async () => {
    renderWithQueries(
      <OperatorMemberDetails
        memberId="m-1"
        getAnyMember={() => Promise.reject(new NetworkError())}
        onPartner={vi.fn()}
        onBack={vi.fn()}
      />,
    )

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load the member')
  })

  it('says when the member does not exist', async () => {
    renderWithQueries(
      <OperatorMemberDetails
        memberId="m-9"
        getAnyMember={() =>
          Promise.reject(new ApiError(404, [{ status: 404, code: 'not_found', title: 'Not Found' }]))
        }
        onPartner={vi.fn()}
        onBack={vi.fn()}
      />,
    )

    expect(await screen.findByText('Member not found.')).toBeInTheDocument()
  })
})

describe('PlatformSummary', () => {
  const summary: Summary = {
    partnerCount: 2,
    memberCount: 1,
    programs: [
      {
        partnerId: 'p-1',
        partnerName: 'Acme',
        name: 'Acme Points',
        currency: 'ACME',
        earned: 5345357,
        redeemed: 21323,
        outstanding: 5324034,
      },
    ],
  }

  it("shows the platform's totals, and each program's points, aligned and separated, with its partner as a link", async () => {
    const user = userEvent.setup()
    const onPartner = vi.fn()
    renderWithQueries(
      <PlatformSummary getPlatformSummary={() => Promise.resolve(summary)} onPartner={onPartner} />,
    )

    expect(statsOf(await screen.findByRole('list', { name: 'Totals' }))).toEqual([
      ['Partners', '2'],
      ['Members', '1'],
    ])
    const programs = screen.getByRole('table', { name: 'Programs' })
    expect(rowsOf(programs)).toEqual([['Acme', 'Acme Points (ACME)', '5,345,357', '21,323', '5,324,034']])
    expect(screen.queryByRole('heading', { name: 'Platform' })).not.toBeInTheDocument()

    expect(within(programs).getByText('5,345,357')).toHaveClass('num')
    expect(within(programs).getByRole('columnheader', { name: 'Earned' })).toHaveClass('num')

    const partner = within(programs).getByRole('button', { name: 'Acme' })
    expect(partner).toHaveClass('link-button')
    await user.click(partner)
    expect(onPartner).toHaveBeenCalledWith('p-1')
  })

  it('says when the platform has no programs, and when the summary fails', async () => {
    renderWithQueries(
      <PlatformSummary
        getPlatformSummary={() => Promise.resolve({ ...summary, programs: [] })}
        onPartner={vi.fn()}
      />,
    )
    expect(await screen.findByText('No programs yet.')).toBeInTheDocument()

    renderWithQueries(
      <PlatformSummary getPlatformSummary={() => Promise.reject(new NetworkError())} onPartner={vi.fn()} />,
    )
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load the summary')
  })
})
