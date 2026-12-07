import { useQuery } from '@tanstack/react-query'
import { type FormEvent, type ReactNode, useEffect, useId, useState } from 'react'
import type { Collection, OperatorPartner, Page } from '../api/types.ts'
import { queryKeys } from '../queries/keys.ts'

/** The partners the audit log's filter offers: the API's largest page (D25). */
const PARTNERS_PAGE: Page = { number: 1, size: 100 }

/** A list's filters, as a widget of its page's side column (D25). */
function FiltersWidget({ children }: { children: ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id}>
      <h2 id={id}>Filters</h2>
      {children}
    </section>
  )
}

/** The operator's search of members by email, which follows the URL's, as going back changes it. */
export function MemberFilters({
  email,
  onSearch,
}: {
  email: string | undefined
  onSearch: (email: string) => void
}) {
  const [text, setText] = useState(email ?? '')
  useEffect(() => setText(email ?? ''), [email])

  const submit = (event: FormEvent) => {
    event.preventDefault()
    onSearch(text.trim())
  }

  return (
    <FiltersWidget>
      <search aria-label="Search members">
        <form onSubmit={submit}>
          <p>
            <label>
              Email <input type="search" value={text} onChange={(event) => setText(event.target.value)} />
            </label>
          </p>
          <button type="submit">Search</button>
        </form>
      </search>
    </FiltersWidget>
  )
}

type AuditFiltersProps = {
  listAllPartners: (page?: Page) => Promise<Collection<OperatorPartner>>
  /** The partner whose entries to show, or undefined for every partner's. */
  partnerId: string | undefined
  onPartnerChange: (partnerId: string | undefined) => void
}

/**
 * The choice of the partner whose audit log to show, or every partner's,
 * among the first page of the operator's partners; a chosen partner past it
 * stays chosen.
 */
export function AuditFilters({ listAllPartners, partnerId, onPartnerChange }: AuditFiltersProps) {
  const id = useId()
  const partners = useQuery({
    queryKey: queryKeys.operator.partners(PARTNERS_PAGE),
    queryFn: () => listAllPartners(PARTNERS_PAGE),
  })
  const items = partners.data?.items ?? []
  const listed = items.some((partner) => partner.id === partnerId)

  return (
    <FiltersWidget>
      <p>
        <label htmlFor={id}>Partner</label>
        <select
          id={id}
          value={partnerId ?? ''}
          onChange={(e) => onPartnerChange(e.target.value || undefined)}
        >
          <option value="">Every partner</option>
          {partnerId && !listed && <option value={partnerId}>The chosen partner</option>}
          {items.map((partner) => (
            <option key={partner.id} value={partner.id}>
              {partner.name}
            </option>
          ))}
        </select>
      </p>
    </FiltersWidget>
  )
}
