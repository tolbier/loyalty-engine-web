import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ApiError, NetworkError } from '../api/errors.ts'
import type { Collection, Member, Program, Wallet } from '../api/types.ts'
import { renderWithQueries } from '../test/renderWithQueries.tsx'
import { MemberDetails } from './MemberDetails.tsx'

const ada: Member = { id: 'ada', name: 'Ada Lovelace', email: 'ada@example.com', wallets: [] }

const adaWallets: Collection<Wallet> = {
  items: [{ id: 'w-1', memberId: 'ada', accounts: [{ currency: 'ACME', balance: 120 }] }],
  total: 1,
  pages: { first: null, prev: null, next: null, last: null },
}

const acmePrograms: Collection<Program> = {
  items: [{ id: 'p-1', name: 'Acme Points', currency: 'ACME' }],
  total: 1,
  pages: { first: null, prev: null, next: null, last: null },
}

const noPrograms: Collection<Program> = { ...acmePrograms, items: [], total: 0 }

const notFound = new ApiError(404, [{ status: 404, code: 'not_found', title: 'Not Found' }])

function renderDetails({
  getMember = () => Promise.resolve(ada),
  listMemberWallets = () => Promise.resolve(adaWallets),
  listPrograms = () => Promise.resolve(acmePrograms),
  onBack = () => {},
}: {
  getMember?: (id: string) => Promise<Member>
  listMemberWallets?: (id: string) => Promise<Collection<Wallet>>
  listPrograms?: () => Promise<Collection<Program>>
  onBack?: () => void
} = {}) {
  return renderWithQueries(
    <MemberDetails
      memberId="ada"
      getMember={getMember}
      listMemberWallets={listMemberWallets}
      listPrograms={listPrograms}
      earnPoints={() => Promise.reject(new Error('not used'))}
      redeemPoints={() => Promise.reject(new Error('not used'))}
      listWalletTransactions={() =>
        Promise.resolve({ items: [], total: 0, pages: { first: null, prev: null, next: null, last: null } })
      }
      reverseTransaction={() => Promise.reject(new Error('not used'))}
      onMoved={() => {}}
      onBack={onBack}
    />,
  )
}

describe('MemberDetails', () => {
  it('[FE_1_6] shows that the member is loading while the request is pending', () => {
    renderDetails({ getMember: () => new Promise(() => {}) })

    expect(screen.getByText('Loading member…')).toBeInTheDocument()
  })

  it('[FE_1_6] shows the member and the wallets from their own endpoint', async () => {
    const getMember = vi.fn(() => Promise.resolve(ada))
    const listMemberWallets = vi.fn(() => Promise.resolve(adaWallets))
    renderDetails({ getMember, listMemberWallets })

    expect(await screen.findByRole('heading', { level: 2, name: 'Ada Lovelace' })).toBeInTheDocument()
    expect(screen.getByText('ada@example.com')).toBeInTheDocument()
    expect(await screen.findByText('w-1')).toBeInTheDocument()
    expect(getMember).toHaveBeenCalledWith('ada')
    expect(listMemberWallets).toHaveBeenCalledWith('ada', undefined)
  })

  it('[FE_1_6] shows a not-found state for an unknown member, without wallets', async () => {
    renderDetails({
      getMember: () => Promise.reject(notFound),
      listMemberWallets: () => Promise.reject(notFound),
    })

    expect(await screen.findByText('Member not found.')).toBeInTheDocument()
    expect(screen.queryByText(/wallets/i)).not.toBeInTheDocument()
  })

  it('[FE_1_6] shows an error when the member cannot be loaded', async () => {
    renderDetails({ getMember: () => Promise.reject(new NetworkError()) })

    expect(
      await screen.findByText('Could not load the member: the API could not be reached.'),
    ).toBeInTheDocument()
  })

  it('[FE_1_6] goes back to the members', async () => {
    const user = userEvent.setup()
    const onBack = vi.fn()
    renderDetails({ onBack })

    await user.click(screen.getByRole('button', { name: 'Back to members' }))

    expect(onBack).toHaveBeenCalled()
  })

  it('[FE_4_3] offers the points form only for a member with wallets', async () => {
    const { unmount } = renderDetails({
      getMember: () => Promise.resolve({ ...ada, wallets: adaWallets.items }),
    })
    expect(await screen.findByRole('heading', { name: 'Earn or redeem points' })).toBeInTheDocument()
    unmount()

    renderDetails()
    expect(await screen.findByRole('heading', { name: 'Ada Lovelace' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Earn or redeem points' })).not.toBeInTheDocument()
  })

  it("[FE_5_4] offers the partner's programs in the points form", async () => {
    renderDetails({ getMember: () => Promise.resolve({ ...ada, wallets: adaWallets.items }) })

    expect(await screen.findByRole('option', { name: 'Acme Points (ACME)' })).toBeInTheDocument()
  })

  it('[FE_5_4] says so instead of the points form when the partner has no programs', async () => {
    renderDetails({
      getMember: () => Promise.resolve({ ...ada, wallets: adaWallets.items }),
      listPrograms: () => Promise.resolve(noPrograms),
    })

    expect(await screen.findByText('Your partner has no programs yet.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Earn points' })).not.toBeInTheDocument()
  })

  it('[FE_5_4] says so when the programs cannot be loaded', async () => {
    renderDetails({
      getMember: () => Promise.resolve({ ...ada, wallets: adaWallets.items }),
      listPrograms: () => Promise.reject(new NetworkError()),
    })

    expect(await screen.findByText(/Could not load the programs/)).toBeInTheDocument()
  })

  it('[FE_7_18] shows the wallets above the transactions, apart from the points form', async () => {
    const { container } = renderDetails({
      getMember: () => Promise.resolve({ ...ada, wallets: adaWallets.items }),
    })

    const wallets = await screen.findByRole('table', { name: 'Wallets' })
    expect(container.querySelector('.page__lead')).toContainElement(wallets)
    expect(container.querySelector('.page__side')).not.toContainElement(wallets)
  })
})
