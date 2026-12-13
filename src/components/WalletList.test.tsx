import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { NetworkError } from '../api/errors.ts'
import type { Collection, Page, Program, Wallet } from '../api/types.ts'
import { renderWithQueries } from '../test/renderWithQueries.tsx'
import { WalletList } from './WalletList.tsx'

function wallets(items: Wallet[], { total = items.length, number = 1, last = 1 } = {}): Collection<Wallet> {
  const page = (n: number): Page => ({ number: n, size: 2 })
  return {
    items,
    total,
    pages: {
      first: page(1),
      prev: number > 1 ? page(number - 1) : null,
      next: number < last ? page(number + 1) : null,
      last: page(last),
    },
  }
}

const w1: Wallet = { id: 'w-1', memberId: 'ada', accounts: [{ currency: 'ACME', balance: 120 }] }
const w2: Wallet = { id: 'w-2', memberId: 'ada', accounts: [] }
const w3: Wallet = { id: 'w-3', memberId: 'ada', accounts: [{ currency: 'ACME', balance: 7 }] }
const beta: Wallet = {
  id: 'w-4',
  memberId: 'ada',
  accounts: [
    { currency: 'ACME', balance: 1500 },
    { currency: 'BETA', balance: 5 },
  ],
}

const listPrograms = (): Promise<Collection<Program>> =>
  Promise.resolve({
    items: [{ id: 'p-1', name: 'Acme Points', currency: 'ACME' }],
    total: 1,
    pages: { first: null, prev: null, next: null, last: null },
  })

describe('WalletList', () => {
  it('[FE_7_18] shows that the wallets are loading while the request is pending', () => {
    renderWithQueries(
      <WalletList
        memberId="ada"
        listPrograms={listPrograms}
        listMemberWallets={() => new Promise(() => {})}
      />,
    )

    expect(screen.getByText('Loading wallets…')).toBeInTheDocument()
  })

  it('[FE_7_18] shows each balance of the wallets by program, or by currency for one it does not know', async () => {
    const listMemberWallets = vi.fn(() => Promise.resolve(wallets([w1, w2, beta])))
    renderWithQueries(
      <WalletList memberId="ada" listPrograms={listPrograms} listMemberWallets={listMemberWallets} />,
    )

    const table = await screen.findByRole('table', { name: 'Wallets' })
    await within(table).findAllByText('Acme Points')
    const rows = within(table).getAllByRole('row')
    expect(
      rows.slice(1).map((row) =>
        within(row)
          .getAllByRole('cell')
          .map((c) => c.textContent),
      ),
    ).toEqual([
      ['Acme Points', '120 ACME', 'w-1'],
      ['', 'No points', 'w-2'],
      ['Acme Points', '1,500 ACME', 'w-4'],
      ['BETA', '5 BETA', 'w-4'],
    ])
    expect(screen.queryByRole('navigation', { name: 'Wallets pages' })).not.toBeInTheDocument()
    expect(listMemberWallets).toHaveBeenCalledWith('ada', undefined)
  })

  it('[FE_7_18] shows a message when the member has no wallets', async () => {
    renderWithQueries(
      <WalletList
        memberId="ada"
        listPrograms={listPrograms}
        listMemberWallets={() => Promise.resolve(wallets([]))}
      />,
    )

    expect(await screen.findByText('This member has no wallets.')).toBeInTheDocument()
  })

  it('[FE_7_18] shows an error when the wallets cannot be loaded', async () => {
    renderWithQueries(
      <WalletList
        memberId="ada"
        listPrograms={listPrograms}
        listMemberWallets={() => Promise.reject(new NetworkError())}
      />,
    )

    expect(
      await screen.findByText('Could not load the wallets: the API could not be reached.'),
    ).toBeInTheDocument()
  })

  it('[FE_7_18] moves between pages of wallets from the API links', async () => {
    const user = userEvent.setup()
    const listMemberWallets = vi.fn((_memberId: string, page?: Page) =>
      Promise.resolve(
        page?.number === 2
          ? wallets([w3], { total: 3, number: 2, last: 2 })
          : wallets([w1, w2], { total: 3, number: 1, last: 2 }),
      ),
    )
    renderWithQueries(
      <WalletList memberId="ada" listPrograms={listPrograms} listMemberWallets={listMemberWallets} />,
    )

    expect(await screen.findByText('of 2')).toBeInTheDocument()
    expect(screen.getByText('3 wallets')).toBeInTheDocument()
    expect(screen.getByRole('spinbutton', { name: 'Page' })).toHaveValue(1)

    await user.click(screen.getByRole('button', { name: 'Next page' }))

    expect(await screen.findByText('w-3')).toBeInTheDocument()
    expect(listMemberWallets).toHaveBeenLastCalledWith('ada', { number: 2, size: 2 })
  })
})
