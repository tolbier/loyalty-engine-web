import { useQuery } from '@tanstack/react-query'
import type { AuditAction, AuditEntry, Collection, Page } from '../api/types.ts'
import { queryKeys } from '../queries/keys.ts'
import { describeError } from './describeError.ts'
import { Pagination } from './Pagination.tsx'

type Props = {
  listAuditEntries: (page?: Page, partnerId?: string) => Promise<Collection<AuditEntry>>
  /** The page to show; undefined is the API's first page. Kept by the parent. */
  page: Page | undefined
  /** The partner whose entries to show, or undefined for every partner's. Kept by the parent. */
  partnerId: string | undefined
  onPageChange: (page: Page) => void
  /** Opens a partner's details. */
  onPartner: (partnerId: string) => void
  /** Shows every partner's entries again. */
  onShowAll: () => void
}

const actionLabels: Record<AuditAction, string> = {
  member_enrolled: 'Enrolled a member',
  points_earned: 'Earned points',
  points_redeemed: 'Redeemed points',
  transaction_reversed: 'Reversed a transaction',
  partner_onboarded: 'Onboarded a partner',
  api_key_created: 'Created an API key',
  api_key_revoked: 'Revoked an API key',
  personal_token_created: 'Created a personal token',
  personal_token_revoked: 'Revoked a personal token',
}

const subjectLabels: Record<AuditEntry['subject']['type'], string> = {
  members: 'Member',
  transactions: 'Transaction',
  partners: 'Partner',
  apiKeys: 'API key',
  personalTokens: 'Personal token',
}

const actorOf = ({ actor }: AuditEntry) =>
  actor.type === 'apiKeys' ? `${actor.label} (API key)` : actor.label

/**
 * The audit log for the operator (API D57): who did what, for which partner,
 * on what, and when, newest first, a page at a time, of every partner or of
 * one. Each entry's partner opens its details.
 */
export function AuditLog({ listAuditEntries, page, partnerId, onPageChange, onPartner, onShowAll }: Props) {
  const entries = useQuery({
    queryKey: queryKeys.operator.auditEntries(page, partnerId),
    queryFn: () => listAuditEntries(page, partnerId),
  })

  return (
    <section aria-labelledby="audit-heading">
      <h2 id="audit-heading">Audit log</h2>
      {partnerId && (
        <p>
          Showing the actions for one partner.{' '}
          <button type="button" onClick={onShowAll}>
            Show all
          </button>
        </p>
      )}
      {entries.isPending && <p>Loading the audit log…</p>}
      {entries.isError && <p role="alert">Could not load the audit log: {describeError(entries.error)}.</p>}
      {entries.isSuccess && entries.data.total === 0 && <p>No actions yet.</p>}
      {entries.isSuccess && entries.data.total > 0 && (
        <>
          <Pagination
            label="Audit log pages"
            pages={entries.data.pages}
            total={entries.data.total}
            noun={['action', 'actions']}
            onPage={onPageChange}
          />
          <table aria-label="Audit log">
            <thead>
              <tr>
                <th scope="col">When</th>
                <th scope="col">Who</th>
                <th scope="col">Partner</th>
                <th scope="col">Action</th>
                <th scope="col">Subject</th>
              </tr>
            </thead>
            <tbody>
              {entries.data.items.map((entry) => (
                <tr key={entry.id}>
                  <td>{new Date(entry.occurredAt).toLocaleString()}</td>
                  <td>{actorOf(entry)}</td>
                  <td>
                    <PartnerCell partner={entry.partner} onPartner={onPartner} />
                  </td>
                  <td>{actionLabels[entry.action]}</td>
                  <td>
                    {subjectLabels[entry.subject.type]} {entry.subject.id}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  )
}

/** An entry's partner, which opens its details, or a dash for none. */
function PartnerCell({
  partner,
  onPartner,
}: {
  partner: AuditEntry['partner']
  onPartner: (partnerId: string) => void
}) {
  if (!partner) return '—'
  return (
    <button type="button" onClick={() => onPartner(partner.id)}>
      {partner.name ?? partner.id}
    </button>
  )
}
