import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Collection, OperatorPartner } from '../api/types.ts'
import { renderWithQueries } from '../test/renderWithQueries.tsx'
import { defaultSettings, settingsOf } from '../test/settings.ts'
import { AuditFilters, MemberFilters } from './Filters.tsx'

const partners: Collection<OperatorPartner> = {
  items: [
    { id: 'p-1', name: 'Acme', memberCount: 0, programs: [] },
    { id: 'p-2', name: 'Globex', memberCount: 0, programs: [] },
  ],
  total: 2,
  pages: { first: null, prev: null, next: null, last: null },
}

describe('MemberFilters', () => {
  it('[FE_7_14] searches by email, keeping the partner, and clears the search with an empty one', async () => {
    const user = userEvent.setup()
    const onFilter = vi.fn()
    renderWithQueries(
      <MemberFilters
        listAllPartners={() => Promise.resolve(partners)}
        getSettings={settingsOf()}
        filter={{ email: 'ada', partnerId: 'p-1' }}
        onFilter={onFilter}
      />,
    )

    expect(screen.getByRole('heading', { name: 'Filters' })).toBeInTheDocument()
    const search = screen.getByRole('searchbox', { name: 'Email' })
    expect(search).toHaveValue('ada')
    await user.clear(search)
    await user.type(search, ' Grace ')
    await user.click(screen.getByRole('button', { name: 'Search' }))
    expect(onFilter).toHaveBeenLastCalledWith({ email: 'Grace', partnerId: 'p-1' })

    await user.clear(search)
    await user.click(screen.getByRole('button', { name: 'Search' }))
    expect(onFilter).toHaveBeenLastCalledWith({ email: undefined, partnerId: 'p-1' })
  })

  it('[FE_7_14] chooses the partner whose members to show, keeping the email, or every partner', async () => {
    const user = userEvent.setup()
    const onFilter = vi.fn()
    renderWithQueries(
      <MemberFilters
        listAllPartners={() => Promise.resolve(partners)}
        getSettings={settingsOf()}
        filter={{ email: 'ada' }}
        onFilter={onFilter}
      />,
    )

    const select = screen.getByRole('combobox', { name: 'Partner' })
    expect(select).toHaveValue('')
    await user.selectOptions(select, await screen.findByRole('option', { name: 'Globex' }))
    expect(onFilter).toHaveBeenLastCalledWith({ email: 'ada', partnerId: 'p-2' })
    await user.selectOptions(select, 'Every partner')
    expect(onFilter).toHaveBeenLastCalledWith({ email: 'ada', partnerId: undefined })
  })
})

describe('AuditFilters', () => {
  it('[FE_7_11] keeps a chosen partner the list does not hold', () => {
    renderWithQueries(
      <AuditFilters
        listAllPartners={() => new Promise(() => {})}
        getSettings={settingsOf()}
        partnerId="p-9"
        onPartnerChange={vi.fn()}
      />,
    )

    expect(screen.getByRole('combobox', { name: 'Partner' })).toHaveValue('p-9')
  })

  it("[FE_11_5] chooses the partner whose entries to show, above the log, from the API's largest page of partners, or every partner", async () => {
    const user = userEvent.setup()
    const onPartnerChange = vi.fn()
    const listAllPartners = vi.fn(() => Promise.resolve(partners))
    renderWithQueries(
      <AuditFilters
        listAllPartners={listAllPartners}
        getSettings={settingsOf({ ...defaultSettings, pagination: { maxSize: 50 } })}
        partnerId="p-1"
        onPartnerChange={onPartnerChange}
      />,
    )

    expect(screen.getByRole('region', { name: 'Filter the audit log' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Filters' })).not.toBeInTheDocument()
    const select = screen.getByRole('combobox', { name: 'Partner' })
    expect(await screen.findByRole('option', { name: 'Globex' })).toBeInTheDocument()
    expect(select).toHaveValue('p-1')
    expect(listAllPartners).toHaveBeenCalledWith({ number: 1, size: 50 })

    await user.selectOptions(select, 'Globex')
    expect(onPartnerChange).toHaveBeenLastCalledWith('p-2')
    await user.selectOptions(select, 'Every partner')
    expect(onPartnerChange).toHaveBeenLastCalledWith(undefined)
  })
})
