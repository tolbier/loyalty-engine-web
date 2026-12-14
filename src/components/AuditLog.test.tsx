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
  onMember: vi.fn(),
}

describe('AuditLog', () => {
  it('[FE_6_8] says when there are no entries, and when the log cannot load', async () => {
    renderWithQueries(<AuditLog {...props} listAuditEntries={() => Promise.resolve(collection([]))} />)
    expect(await screen.findByText('No actions yet.')).toBeInTheDocument()

    renderWithQueries(<AuditLog {...props} listAuditEntries={() => Promise.reject(new NetworkError())} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load the audit log')
  })

  it('[FE_6_10] shows who did what, for which partner, and when, and opens an entry’s partner', async () => {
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

  it('[FE_7_11] reads the page and the partner it is given', async () => {
    const listAuditEntries = vi.fn(() => Promise.resolve(collection([earned])))
    renderWithQueries(
      <AuditLog
        {...props}
        listAuditEntries={listAuditEntries}
        page={{ number: 2, size: 10 }}
        partnerId="p-1"
      />,
    )

    expect(await screen.findByRole('table', { name: 'Audit log' })).toBeInTheDocument()
    expect(listAuditEntries).toHaveBeenCalledWith({ number: 2, size: 10 }, 'p-1')
  })

  it('[FE_8_10] shows its filters below its heading and above the table', async () => {
    renderWithQueries(
      <AuditLog
        {...props}
        filters={<p>The filters</p>}
        listAuditEntries={() => Promise.resolve(collection([earned]))}
      />,
    )

    const table = await screen.findByRole('table', { name: 'Audit log' })
    const filters = screen.getByText('The filters')
    const heading = screen.getByRole('heading', { name: 'Audit log' })
    expect(heading.compareDocumentPosition(filters) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(filters.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('[FE_10_1] describes each action by its details, and opens a movement’s member', async () => {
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
              {
                ...at('e-6', 'webhook_endpoint_set', { url: 'https://acme.test/hooks', enabled: false }),
                subject: { type: 'webhookEndpoints', id: 'we-1' },
              },
              {
                ...at('e-7', 'webhook_secret_rotated', { url: 'https://acme.test/hooks' }),
                subject: { type: 'webhookEndpoints', id: 'we-2' },
              },
              {
                ...at('e-8', 'webhook_event_redelivered', { eventId: 'evt_1' }),
                subject: { type: 'webhookEvents', id: 'wv-1' },
              },
              {
                ...at('e-9', 'api_key_archived', { name: 'Till' }),
                subject: { type: 'apiKeys', id: 'k-2' },
              },
              {
                ...at('e-10', 'operator_invited', { email: 'grace@example.com' }),
                subject: { type: 'users', id: 'x-1' },
              },
              {
                ...at('e-11', 'operator_revoked', { email: 'grace@example.com' }),
                subject: { type: 'users', id: 'x-2' },
              },
              {
                ...at('e-12', 'signed_in_with_demo_link', { email: 'demo@example.com' }),
                subject: { type: 'users', id: 'x-3' },
              },
              {
                ...at('e-13', 'import_created', { totalRows: 1200 }),
                subject: { type: 'imports', id: 'i-1' },
              },
              {
                ...at('e-14', 'import_created', { totalRows: 1 }),
                subject: { type: 'imports', id: 'i-2' },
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
      'https://acme.test/hooks · disabled',
      'https://acme.test/hooks',
      'event evt_1',
      'Till',
      'grace@example.com',
      'grace@example.com',
      'demo@example.com',
      '1,200 rows',
      '1 row',
    ])
    expect(rowsOf(table)[4]!.slice(3, 5)).toEqual(['Invited a user', 'User u-2'])
    const [subject, details] = Array.from(table.querySelectorAll('tbody tr:first-child td')).slice(4)
    expect(subject).toHaveClass('wrap')
    expect(details).toHaveClass('wrap', 'audit-details')
    expect(
      rowsOf(table)
        .slice(5)
        .map((row) => row.slice(3, 5)),
    ).toEqual([
      ['Set the webhook endpoint', 'Webhook endpoint we-1'],
      ['Rotated the webhook secret', 'Webhook endpoint we-2'],
      ['Redelivered a webhook event', 'Webhook event wv-1'],
      ['Deleted an API key', 'API key k-2'],
      ['Invited an operator', 'User x-1'],
      ['Revoked an operator', 'User x-2'],
      ['Signed in with a demo link', 'User x-3'],
      ['Uploaded an import', 'Import i-1'],
      ['Uploaded an import', 'Import i-2'],
    ])

    await user.click(screen.getByRole('button', { name: 'bob@example.com' }))
    expect(onMember).toHaveBeenCalledWith('m-2')
  })

  it("[FE_11_2] labels the change of an API key's addresses, and shows them, any address when none", async () => {
    const changed = (id: string, allowedIps: string[]): AuditEntry => ({
      ...tokenCreated,
      id,
      action: 'api_key_allowed_ips_set',
      subject: { type: 'apiKeys', id: 'k-1' },
      details: { name: 'Shop', allowedIps },
    })
    renderWithQueries(
      <AuditLog
        {...props}
        listAuditEntries={() =>
          Promise.resolve(
            collection([changed('e-1', ['203.0.113.0/24', '2001:db8::1/128']), changed('e-2', [])]),
          )
        }
      />,
    )

    const table = await screen.findByRole('table', { name: 'Audit log' })
    expect(rowsOf(table).map((row) => row.slice(3))).toEqual([
      ["Changed an API key's addresses", 'API key k-1', 'Shop · 203.0.113.0/24, 2001:db8::1/128'],
      ["Changed an API key's addresses", 'API key k-1', 'Shop · any address'],
    ])
  })

  it('[FE_11_9] names a system actor by its name, and shows a member renaming with both names', async () => {
    const renamed: AuditEntry = {
      ...earned,
      id: 'e-3',
      action: 'member_renamed',
      actor: { type: 'system', id: '92869ea7-2f98-4aed-b7d7-85811bb4b1ab', label: 'seed' },
      subject: { type: 'members', id: 's-1' },
      details: {
        member: { id: 'm-1', email: 'ada@example.com' },
        customerReference: 'C-1',
        previousName: 'Ada',
        name: 'Ada Lovelace',
      },
    }
    renderWithQueries(<AuditLog {...props} listAuditEntries={() => Promise.resolve(collection([renamed]))} />)

    const table = await screen.findByRole('table', { name: 'Audit log' })
    const [row] = rowsOf(table)
    expect(row![1]).toBe('seed (system)')
    expect(row!.slice(3)).toEqual([
      'Renamed a member',
      'Member s-1',
      'Ada → Ada Lovelace · ada@example.com · customer C-1',
    ])
  })
})
