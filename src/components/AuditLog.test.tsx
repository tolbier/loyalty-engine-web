import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { NetworkError } from '../api/errors.ts'
import type { AuditEntry, Collection } from '../api/types.ts'
import { renderWithQueries } from '../test/renderWithQueries.tsx'
import { AuditLog } from './AuditLog.tsx'

const rowsOf = (table: HTMLElement) =>
  Array.from(table.querySelectorAll('tbody tr')).map((row) =>
    Array.from(row.querySelectorAll('td')).map((cell) => cell.textContent),
  )

const noPages = { first: null, prev: null, next: null, last: null }
const collection = (items: AuditEntry[]): Collection<AuditEntry> => ({
  items,
  total: items.length,
  pages: noPages,
})

const earned: AuditEntry = {
  id: 'e-1',
  action: 'points_earned',
  occurredAt: '2026-12-07T10:00:00.000000Z',
  actor: { type: 'apiKeys', id: 'k-1', label: 'POS' },
  partner: { id: 'p-1', name: 'Acme' },
  subject: { type: 'transactions', id: 't-1' },
  details: {
    member: { id: 'm-1', email: 'ada@example.com' },
    amount: 50,
    currency: 'ACME',
    program: 'Acme Points',
  },
}

const tokenCreated: AuditEntry = {
  id: 'e-2',
  action: 'personal_token_created',
  occurredAt: '2026-12-07T09:00:00.000000Z',
  actor: { type: 'users', id: 'u-1', label: 'ada@example.com' },
  partner: null,
  subject: { type: 'personalTokens', id: 'pt-1' },
  details: { name: 'CLI' },
}

const props = {
  page: undefined,
  partnerId: undefined,
  onPageChange: vi.fn(),
  onPartner: vi.fn(),
  onShowAll: vi.fn(),
  onMember: vi.fn(),
}

describe('AuditLog', () => {
  it('shows who did what, for which partner, and when, and opens an entry’s partner', async () => {
    const user = userEvent.setup()
    const onPartner = vi.fn()
    renderWithQueries(
      <AuditLog
        {...props}
        listAuditEntries={() => Promise.resolve(collection([earned, tokenCreated]))}
        onPartner={onPartner}
      />,
    )

    const table = await screen.findByRole('table', { name: 'Audit log' })
    expect(rowsOf(table).map((row) => row.slice(1))).toEqual([
      ['POS (API key)', 'Acme', 'Earned points', 'Transaction t-1', '50 ACME, Acme Points · ada@example.com'],
      ['ada@example.com', '—', 'Created a personal token', 'Personal token pt-1', 'CLI'],
    ])
    expect(rowsOf(table)[0]![0]).toBe(new Date(earned.occurredAt).toLocaleString())

    await user.click(screen.getByRole('button', { name: 'Acme' }))
    expect(onPartner).toHaveBeenCalledWith('p-1')
  })

  it('reads the page and the partner it is given, and offers every partner again', async () => {
    const user = userEvent.setup()
    const listAuditEntries = vi.fn(() => Promise.resolve(collection([earned])))
    const onShowAll = vi.fn()
    renderWithQueries(
      <AuditLog
        {...props}
        listAuditEntries={listAuditEntries}
        page={{ number: 2, size: 10 }}
        partnerId="p-1"
        onShowAll={onShowAll}
      />,
    )

    expect(await screen.findByText('Showing the actions for one partner.')).toBeInTheDocument()
    expect(listAuditEntries).toHaveBeenCalledWith({ number: 2, size: 10 }, 'p-1')

    await user.click(screen.getByRole('button', { name: 'Show all' }))
    expect(onShowAll).toHaveBeenCalled()
  })

  it('says when there are no entries, and when the log cannot load', async () => {
    renderWithQueries(<AuditLog {...props} listAuditEntries={() => Promise.resolve(collection([]))} />)
    expect(await screen.findByText('No actions yet.')).toBeInTheDocument()

    renderWithQueries(<AuditLog {...props} listAuditEntries={() => Promise.reject(new NetworkError())} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load the audit log')
  })

  it('describes each action by its details, and opens a movement’s member', async () => {
    const user = userEvent.setup()
    const onMember = vi.fn()
    const at = (id: string, action: AuditEntry['action'], details: AuditEntry['details']): AuditEntry => ({
      ...earned,
      id,
      action,
      details,
    })
    renderWithQueries(
      <AuditLog
        {...props}
        onMember={onMember}
        listAuditEntries={() =>
          Promise.resolve(
            collection([
              at('e-1', 'transaction_reversed', {
                ...earned.details,
                amount: -50,
                reversedTransactionId: 't-0',
              }),
              at('e-2', 'member_enrolled', {
                member: { id: 'm-2', email: 'bob@example.com' },
                customerReference: 'C-1',
              }),
              at('e-3', 'partner_onboarded', {
                partner: 'Globex',
                program: 'Globex Miles',
                currency: 'GLOB',
              }),
              at('e-4', 'points_earned', {}),
              {
                ...at('e-5', 'user_invited', { email: 'lin@acme.com' }),
                subject: { type: 'users', id: 'u-2' },
              },
            ]),
          )
        }
      />,
    )

    const table = await screen.findByRole('table', { name: 'Audit log' })
    expect(rowsOf(table).map((row) => row[5])).toEqual([
      '-50 ACME, Acme Points · ada@example.com · reverses t-0',
      'bob@example.com · customer C-1',
      'Globex · Globex Miles (GLOB)',
      '—',
      'lin@acme.com',
    ])
    expect(rowsOf(table)[4]!.slice(3, 5)).toEqual(['Invited a user', 'User u-2'])

    await user.click(screen.getByRole('button', { name: 'bob@example.com' }))
    expect(onMember).toHaveBeenCalledWith('m-2')
  })
})
