import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import type { AuditAction, AuditDetails, AuditEntry, Collection, Page } from '../api/types.ts'
import { queryKeys } from '../queries/keys.ts'
import { describeError } from './describeError.ts'
import { formatNumber } from './numbers.ts'
import { Pagination } from './Pagination.tsx'
import { TableScroll } from './TableScroll.tsx'

type Props = {
  listAuditEntries: (page?: Page, partnerId?: string) => Promise<Collection<AuditEntry>>
  /** The page to show; undefined is the API's first page. Kept by the parent. */
  page: Page | undefined
  /** The partner whose entries to show, or undefined for every partner's. Kept by the parent. */
  partnerId: string | undefined
  /** The log's filters, shown above its table. */
  filters?: ReactNode
  onPageChange: (page: Page) => void
  /** Opens a partner's details. */
  onPartner: (partnerId: string) => void
  /** Opens a member's details. */
  onMember: (memberId: string) => void
}

const actionLabels: Record<AuditAction, string> = {
  member_enrolled: 'Enrolled a member',
  member_renamed: 'Renamed a member',
  points_earned: 'Earned points',
  points_redeemed: 'Redeemed points',
  transaction_reversed: 'Reversed a transaction',
  partner_onboarded: 'Onboarded a partner',
  api_key_created: 'Created an API key',
  api_key_revoked: 'Revoked an API key',
  api_key_archived: 'Deleted an API key',
  api_key_allowed_ips_set: "Changed an API key's addresses",
  operator_invited: 'Invited an operator',
  operator_revoked: 'Revoked an operator',
  signed_in_with_demo_link: 'Signed in with a demo link',
  personal_token_created: 'Created a personal token',
  personal_token_revoked: 'Revoked a personal token',
  user_invited: 'Invited a user',
  webhook_endpoint_set: 'Set the webhook endpoint',
  webhook_secret_rotated: 'Rotated the webhook secret',
  webhook_event_redelivered: 'Redelivered a webhook event',
  import_created: 'Uploaded an import',
}

const subjectLabels: Record<AuditEntry['subject']['type'], string> = {
  members: 'Member',
  transactions: 'Transaction',
  partners: 'Partner',
  apiKeys: 'API key',
  personalTokens: 'Personal token',
  users: 'User',
  webhookEndpoints: 'Webhook endpoint',
  webhookEvents: 'Webhook event',
  imports: 'Import',
}

const actorOf = ({ actor }: AuditEntry) => {
  if (actor.type === 'apiKeys') return `${actor.label} (API key)`
  if (actor.type === 'system') return `${actor.label} (system)`
  return actor.label
}

/**
 * The audit log for the operator (API D57): who did what, for which partner,
 * on what, and when, newest first, a page at a time, of every partner or of
 * one, which `AuditFilters` chooses, with what each action changed as it was then (API D58). Each entry's
 * partner and member open their details.
 */
export function AuditLog({
  listAuditEntries,
  page,
  partnerId,
  filters,
  onPageChange,
  onPartner,
  onMember,
}: Props) {
  const entries = useQuery({
    queryKey: queryKeys.operator.auditEntries(page, partnerId),
    queryFn: () => listAuditEntries(page, partnerId),
  })

  return (
    <section aria-labelledby="audit-heading">
      <h2 id="audit-heading">Audit log</h2>
      {filters}
      {entries.isPending && <p>Loading the audit log…</p>}
      {entries.isError && <p role="alert">Could not load the audit log: {describeError(entries.error)}.</p>}
      {entries.isSuccess && entries.data.total === 0 && <p className="empty-state">No actions yet.</p>}
      {entries.isSuccess && entries.data.total > 0 && (
        <>
          <Pagination
            label="Audit log pages"
            pages={entries.data.pages}
            total={entries.data.total}
            noun={['action', 'actions']}
            onPage={onPageChange}
          />
          <TableScroll label="Audit log">
            <table aria-label="Audit log">
              <thead>
                <tr>
                  <th scope="col">When</th>
                  <th scope="col">Who</th>
                  <th scope="col">Partner</th>
                  <th scope="col">Action</th>
                  <th scope="col">Subject</th>
                  <th scope="col">Details</th>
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
                    <td className="wrap">
                      {subjectLabels[entry.subject.type]} {entry.subject.id}
                    </td>
                    <td className="wrap audit-details">
                      <DetailsCell details={entry.details} onMember={onMember} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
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
    <button type="button" className="link-button" onClick={() => onPartner(partner.id)}>
      {partner.name ?? partner.id}
    </button>
  )
}

/**
 * What an entry's action changed: a movement's amount, program, and member,
 * an enrolment's member, a renaming's names and member, a key's or token's name, a key's addresses, an
 * invited user's email, an onboarding's partner and program, a webhook
 * endpoint's URL, a redelivered event, or an import's rows; a dash when the
 * entry has none.
 */
function DetailsCell({ details, onMember }: { details: AuditDetails; onMember: (memberId: string) => void }) {
  const { member } = details
  const parts: ReactNode[] = []
  if (details.amount !== undefined)
    parts.push(`${formatNumber(details.amount)} ${details.currency}, ${details.program}`)
  if (details.partner) parts.push(`${details.partner} · ${details.program} (${details.currency})`)
  if (details.previousName) parts.push(`${details.previousName} → ${details.name}`)
  else if (details.name) parts.push(details.name)
  if (details.allowedIps)
    parts.push(details.allowedIps.length > 0 ? details.allowedIps.join(', ') : 'any address')
  if (details.email) parts.push(details.email)
  if (member)
    parts.push(
      <button key="member" type="button" className="link-button" onClick={() => onMember(member.id)}>
        {member.email}
      </button>,
    )
  if (details.customerReference) parts.push(`customer ${details.customerReference}`)
  if (details.reversedTransactionId) parts.push(`reverses ${details.reversedTransactionId}`)
  if (details.url) parts.push(details.url)
  if (details.enabled === false) parts.push('disabled')
  if (details.eventId) parts.push(`event ${details.eventId}`)
  if (details.totalRows !== undefined)
    parts.push(`${formatNumber(details.totalRows)} ${details.totalRows === 1 ? 'row' : 'rows'}`)
  if (parts.length === 0) return '—'
  return parts.flatMap((part, index) => (index === 0 ? [part] : [' · ', part]))
}
