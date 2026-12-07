import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Collection, OperatorPartner } from '../api/types.ts'
import { renderWithQueries } from '../test/renderWithQueries.tsx'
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
  it('searches by email, and clears the search with an empty one', async () => {
    const user = userEvent.setup()
    const onSearch = vi.fn()
    renderWithQueries(<MemberFilters email="ada" onSearch={onSearch} />)

    expect(screen.getByRole('heading', { name: 'Filters' })).toBeInTheDocument()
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
})

describe('AuditFilters', () => {
  it("chooses the partner whose entries to show, from the operator's partners, or every partner", async () => {
    const user = userEvent.setup()
    const onPartnerChange = vi.fn()
    const listAllPartners = vi.fn(() => Promise.resolve(partners))
    renderWithQueries(
      <AuditFilters listAllPartners={listAllPartners} partnerId="p-1" onPartnerChange={onPartnerChange} />,
    )

    expect(screen.getByRole('heading', { name: 'Filters' })).toBeInTheDocument()
    const select = screen.getByRole('combobox', { name: 'Partner' })
    expect(await screen.findByRole('option', { name: 'Globex' })).toBeInTheDocument()
    expect(select).toHaveValue('p-1')
    expect(listAllPartners).toHaveBeenCalledWith({ number: 1, size: 100 })

    await user.selectOptions(select, 'Globex')
    expect(onPartnerChange).toHaveBeenLastCalledWith('p-2')
    await user.selectOptions(select, 'Every partner')
    expect(onPartnerChange).toHaveBeenLastCalledWith(undefined)
  })

  it('keeps a chosen partner the list does not hold', () => {
    renderWithQueries(
      <AuditFilters
        listAllPartners={() => new Promise(() => {})}
        partnerId="p-9"
        onPartnerChange={vi.fn()}
      />,
    )

    expect(screen.getByRole('combobox', { name: 'Partner' })).toHaveValue('p-9')
  })
})
