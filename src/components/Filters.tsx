import { useQuery } from '@tanstack/react-query'
import { type FormEvent, type ReactNode, useEffect, useId, useState } from 'react'
import type { Collection, MemberFilter, OperatorPartner, Page } from '../api/types.ts'
import { queryKeys } from '../queries/keys.ts'
import { type GetSettings, largestPage, useSettings } from '../queries/settings.ts'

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

type PartnerOptionsProps = {
  listAllPartners: (page?: Page) => Promise<Collection<OperatorPartner>>
  /** The API's limits, whose largest page holds the partners offered (API D71). */
  getSettings: GetSettings
  /** The chosen partner, or undefined for every partner. */
  partnerId: string | undefined
  onPartnerChange: (partnerId: string | undefined) => void
}

/**
 * The choice of a partner, or every partner, among the first page of the
 * operator's partners, as large as the API allows; a chosen partner past it
 * stays chosen.
 */
function PartnerSelect({ listAllPartners, getSettings, partnerId, onPartnerChange }: PartnerOptionsProps) {
  const id = useId()
  const settings = useSettings(getSettings)
  const page = settings.data && largestPage(settings.data)
  const partners = useQuery({
    queryKey: queryKeys.operator.partners(page),
    queryFn: () => listAllPartners(page),
    enabled: page !== undefined,
  })
  const items = partners.data?.items ?? []
  const listed = items.some((partner) => partner.id === partnerId)

  return (
    <p>
      <label htmlFor={id}>Partner</label>
      <select id={id} value={partnerId ?? ''} onChange={(e) => onPartnerChange(e.target.value || undefined)}>
        <option value="">Every partner</option>
        {partnerId && !listed && <option value={partnerId}>The chosen partner</option>}
        {items.map((partner) => (
          <option key={partner.id} value={partner.id}>
            {partner.name}
          </option>
        ))}
      </select>
    </p>
  )
}

type MemberFiltersProps = Pick<PartnerOptionsProps, 'listAllPartners' | 'getSettings'> & {
  /** The filters of the URL, which these follow, as going back changes them. */
  filter: MemberFilter
  /** Applies new filters; an empty email or no partner drops that filter. */
  onFilter: (filter: MemberFilter) => void
}

/**
 * The operator's filters of members: a search by email, applied with
 * *Search*, and a partner, applied when chosen, each keeping the other.
 */
export function MemberFilters({ listAllPartners, getSettings, filter, onFilter }: MemberFiltersProps) {
  const [text, setText] = useState(filter.email ?? '')
  useEffect(() => setText(filter.email ?? ''), [filter.email])

  const submit = (event: FormEvent) => {
    event.preventDefault()
    onFilter({ ...filter, email: text.trim() || undefined })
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
          <PartnerSelect
            listAllPartners={listAllPartners}
            getSettings={getSettings}
            partnerId={filter.partnerId}
            onPartnerChange={(partnerId) => onFilter({ ...filter, partnerId })}
          />
          <button type="submit">Search</button>
        </form>
      </search>
    </FiltersWidget>
  )
}

/**
 * The choice of the partner whose audit log to show, or every partner's,
 * above the log's table, which needs the page's width.
 */
export function AuditFilters(props: PartnerOptionsProps) {
  return (
    <section aria-label="Filter the audit log" className="inline-filters">
      <PartnerSelect {...props} />
    </section>
  )
}
