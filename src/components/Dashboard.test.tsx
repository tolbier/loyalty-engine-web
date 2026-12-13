import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { NetworkError } from '../api/errors.ts'
import type { Activity } from '../api/types.ts'
import { renderWithQueries } from '../test/renderWithQueries.tsx'
import { statsOf } from '../test/stats.ts'
import { Overview } from './Dashboard.tsx'

const activity: Activity = {
  memberCount: 12,
  programs: [
    { name: 'Acme Points', currency: 'ACME', earned: 500, redeemed: 120, outstanding: 380 },
    { name: 'Acme Miles', currency: 'MILES', earned: 0, redeemed: 0, outstanding: 0 },
  ],
}

function setup(getActivity: () => Promise<Activity>) {
  renderWithQueries(<Overview getActivity={getActivity} />)
}

describe('Overview', () => {
  it('[FE_4_6] shows an error when the overview cannot be loaded', async () => {
    setup(() => Promise.reject(new NetworkError({ cause: new TypeError('offline') })))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not load the overview: the API could not be reached.',
    )
  })

  it('[FE_7_13] shows the number of members, and a card per program with its points earned, redeemed, and outstanding', async () => {
    setup(() => Promise.resolve(activity))

    expect(statsOf(await screen.findByRole('list', { name: 'Totals' }))).toEqual([['Members', '12']])
    expect(statsOf(screen.getByRole('list', { name: 'Acme Points (ACME)' }))).toEqual([
      ['Earned', '500'],
      ['Redeemed', '120'],
      ['Outstanding', '380'],
    ])
    expect(statsOf(screen.getByRole('list', { name: 'Acme Miles (MILES)' }))).toEqual([
      ['Earned', '0'],
      ['Redeemed', '0'],
      ['Outstanding', '0'],
    ])
    expect(screen.getByRole('heading', { name: 'Acme Points (ACME)' })).toBeInTheDocument()
    expect(screen.queryByRole('table', { name: 'Points per program' })).not.toBeInTheDocument()
  })

  it('[FE_7_15] shows the number of members of a partner without programs', async () => {
    setup(() => Promise.resolve({ memberCount: 1, programs: [] }))

    expect(statsOf(await screen.findByRole('list', { name: 'Totals' }))).toEqual([['Members', '1']])
  })
})
