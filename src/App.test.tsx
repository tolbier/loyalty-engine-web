import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useNavigate } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { App } from './App.tsx'
import type { ApiClient } from './api/client.ts'
import { ApiError } from './api/errors.ts'
import type {
  AuditEntry,
  Collection,
  Import,
  ImportRow,
  ImportRowStatus,
  Member,
  MemberAccount,
  MemberMovement,
  OperatorMember,
  OperatorPartner,
  Page,
  PartnerTransaction,
  Session,
} from './api/types.ts'
import { axeViolations } from './test/axe.ts'
import { renderWithQueries } from './test/renderWithQueries.tsx'
import { settingsOf } from './test/settings.ts'
import { statsOf } from './test/stats.ts'

const sessionWith = (roles: string[]): Session => ({
  user: { id: 'u-1', email: 'grace@example.com', roles },
  csrfToken: 'csrf-1',
})
const signedOut = () =>
  Promise.reject(new ApiError(401, [{ status: 401, code: 'unauthenticated', title: 'Unauthorized' }]))

/** An API whose user is signed in as an operator, unless a test overrides it. */
function fakeApi(overrides: Partial<ApiClient> = {}): ApiClient {
  const unused = () => Promise.reject(new Error('not used in this test'))
  const client: ApiClient = {
    // A chosen partner's client is the same fake unless a test gives one.
    forPartner: () => client,
    getHealth: () => Promise.resolve({ status: 'ok' }),
    getSettings: settingsOf(),
    listMembers: unused,
    listAllPartners: () => Promise.resolve(emptyCollection()),
    getAnyPartner: unused,
    onboardPartner: unused,
    listAllMembers: () => Promise.resolve(emptyCollection()),
    getAnyMember: unused,
    listOwnAccounts: unused,
    listOwnMovements: unused,
    addOwnEmail: unused,
    verifyEmail: unused,
    getActivity: () => Promise.resolve({ memberCount: 0, programs: [] }),
    listTransactions: () => Promise.resolve(emptyCollection()),
    getPlatformSummary: () => Promise.resolve({ partnerCount: 1, memberCount: 0, programs: [] }),
    getReconciliation: () => Promise.resolve({ reconciled: true, discrepancies: [] }),
    listAuditEntries: () => Promise.resolve(emptyCollection()),
    listOperators: () => Promise.resolve([]),
    inviteOperator: unused,
    revokeOperator: unused,
    getMember: unused,
    listMemberWallets: unused,
    enrolMember: unused,
    listPrograms: () =>
      Promise.resolve({
        items: [{ id: 'p-1', name: 'Demo Points', currency: 'DEMO' }],
        total: 1,
        pages: { first: null, prev: null, next: null, last: null },
      }),
    earnPoints: unused,
    redeemPoints: unused,
    listWalletTransactions: () => Promise.resolve(emptyCollection()),
    reverseTransaction: unused,
    requestSignInLink: unused,
    signIn: unused,
    getCurrentUser: () => Promise.resolve(sessionWith(['operator'])),
    signOut: unused,
    listApiKeys: unused,
    createApiKey: unused,
    revokeApiKey: unused,
    archiveApiKey: unused,
    setApiKeyAllowedIps: unused,
    listPartnerUsers: unused,
    inviteUser: unused,
    getWebhookEndpoint: unused,
    putWebhookEndpoint: unused,
    rotateWebhookSecret: unused,
    listWebhookEvents: unused,
    getWebhookEvent: unused,
    redeliverWebhookEvent: unused,
    listDemoDeliveries: unused,
    uploadImport: unused,
    listImports: unused,
    getImport: unused,
    listImportRows: unused,
    ...overrides,
  }
  return client
}

/** A fake API whose session is a partner user's, who opens the Partner section. */
const partnerApi = (overrides: Partial<ApiClient> = {}) =>
  fakeApi({ getCurrentUser: () => Promise.resolve(sessionWith(['partner_user'])), ...overrides })

const noPages = { first: null, prev: null, next: null, last: null }
const emptyCollection = <T,>(): Collection<T> => ({ items: [], total: 0, pages: noPages })
const ada: Member = { id: 'ada', name: 'Ada Lovelace', email: 'ada@example.com', wallets: [] }

/** A fake API whose session is a member's, who opens the Wallet section. */
const memberApi = (overrides: Partial<ApiClient> = {}) =>
  fakeApi({
    getCurrentUser: () => Promise.resolve(sessionWith(['member'])),
    listOwnAccounts: () =>
      Promise.resolve<MemberAccount[]>([
        { partnerName: 'Acme', programName: 'Acme Points', currency: 'ACME', balance: 40 },
      ]),
    listOwnMovements: () => Promise.resolve(emptyCollection<MemberMovement>()),
    ...overrides,
  })

/** The members list, apart from the overview that also names members. */
const membersList = () => screen.findByRole('region', { name: 'Members' })

/** The page's side column of widgets, once it is laid out. */
const sideColumn = (container: HTMLElement) =>
  waitFor(() => {
    const side = container.querySelector<HTMLElement>('.page__side')
    if (!side) throw new Error('no side column yet')
    return side
  })

/** Renders the app at a URL, as the browser would open it. */
function renderAt(path: string, api: ApiClient) {
  return renderWithQueries(
    <MemoryRouter initialEntries={[path]}>
      <App api={api} />
    </MemoryRouter>,
  )
}

/**
 * Stands for the browser's history, which changes the managed partner of the
 * URL without leaving the managed partner's route.
 */
function GoToManaged({ id, name }: { id: string; name: string }) {
  const navigate = useNavigate()
  return (
    <button type="button" onClick={() => navigate(`/operator/partners/${id}/manage/webhooks`)}>
      Go to {name}
    </button>
  )
}

describe('App', () => {
  it('[FE_3_2] opens a member from its URL', async () => {
    renderAt(
      '/partner/members/ada',
      partnerApi({
        getMember: (id) => (id === 'ada' ? Promise.resolve(ada) : Promise.reject(new Error(id))),
        listMemberWallets: () => Promise.resolve(emptyCollection()),
      }),
    )

    expect(await screen.findByRole('heading', { name: 'Ada Lovelace' })).toBeInTheDocument()
  })

  it('[FE_3_2] goes back to the members from a member opened by its URL', async () => {
    const user = userEvent.setup()
    renderAt(
      '/partner/members/ada',
      partnerApi({
        getMember: () => Promise.resolve(ada),
        listMemberWallets: () => Promise.resolve(emptyCollection()),
        listMembers: () => Promise.resolve(emptyCollection<Member>()),
      }),
    )

    await user.click(await screen.findByRole('button', { name: 'Back to members' }))

    expect(await screen.findByRole('heading', { name: 'Members' })).toBeInTheDocument()
  })

  it('[FE_4_4] earns points for a member and reloads the wallet balances', async () => {
    const user = userEvent.setup()
    let balance = 120
    const wallet = () => ({ id: 'w-1', memberId: 'ada', accounts: [{ currency: 'DEMO', balance }] })
    renderAt(
      '/partner/members/ada',
      partnerApi({
        getMember: () => Promise.resolve({ ...ada, wallets: [wallet()] }),
        listMemberWallets: () =>
          Promise.resolve({
            items: [wallet()],
            total: 1,
            pages: { first: null, prev: null, next: null, last: null },
          }),
        earnPoints: (_walletId, { amount }) => {
          balance += amount
          return Promise.resolve({
            id: 't-1',
            kind: 'earn',
            externalReference: null,
            reason: null,
            insertedAt: '2026-12-04T10:00:00Z',
            entries: [],
            accounts: [{ currency: 'DEMO', balance }],
            points: [],
            reverses: null,
          })
        },
      }),
    )

    expect(await screen.findByRole('cell', { name: '120 DEMO' })).toBeInTheDocument()
    await user.type(screen.getByLabelText('Amount'), '30')
    await user.click(screen.getByRole('button', { name: 'Earn points' }))

    expect(await screen.findByRole('cell', { name: '150 DEMO' })).toBeInTheDocument()
  })

  it('[FE_4_4] reverses a transaction from the history and reloads the balances and the history', async () => {
    const user = userEvent.setup()
    let balance = 150
    let reversed = false
    const wallet = () => ({ id: 'w-1', memberId: 'ada', accounts: [{ currency: 'DEMO', balance }] })
    const noPages = { first: null, prev: null, next: null, last: null }
    const tx = (id: string, kind: 'earn' | 'reversal', amount: number) => ({
      id,
      kind,
      externalReference: null,
      reason: kind === 'reversal' ? 'refund' : null,
      insertedAt: '2026-12-04T10:00:00Z',
      entries: [],
      accounts: [{ currency: 'DEMO', balance }],
      points: [{ amount, currency: 'DEMO' }],
      reverses: kind === 'reversal' ? 't-1' : null,
    })
    renderAt(
      '/partner/members/ada',
      partnerApi({
        getMember: () => Promise.resolve({ ...ada, wallets: [wallet()] }),
        listMemberWallets: () => Promise.resolve({ items: [wallet()], total: 1, pages: noPages }),
        listWalletTransactions: () => {
          const items = reversed
            ? [tx('t-2', 'reversal', -30), tx('t-1', 'earn', 30)]
            : [tx('t-1', 'earn', 30)]
          return Promise.resolve({ items, total: items.length, pages: noPages })
        },
        reverseTransaction: () => {
          reversed = true
          balance -= 30
          return Promise.resolve(tx('t-2', 'reversal', -30))
        },
      }),
    )

    await user.click(await screen.findByRole('button', { name: 'Reverse transaction t-1' }))
    await user.selectOptions(screen.getByLabelText('Reason'), 'refund')
    await user.click(screen.getByRole('button', { name: 'Confirm reversal' }))

    expect(await screen.findByRole('cell', { name: '120 DEMO' })).toBeInTheDocument()
    expect(await screen.findByText('Reversed')).toBeInTheDocument()
  })

  it('[FE_4_5] refreshes balances and history only once the API confirms a movement', async () => {
    const user = userEvent.setup()
    const wallet = { id: 'w-1', memberId: 'ada', accounts: [{ currency: 'DEMO', balance: 120 }] }
    const noPages = { first: null, prev: null, next: null, last: null }
    let confirm: (() => void) | undefined
    const reads = { wallets: 0, transactions: 0 }
    renderAt(
      '/partner/members/ada',
      partnerApi({
        getMember: () => Promise.resolve({ ...ada, wallets: [wallet] }),
        listMemberWallets: () => {
          reads.wallets++
          return Promise.resolve({ items: [wallet], total: 1, pages: noPages })
        },
        listWalletTransactions: () => {
          reads.transactions++
          return Promise.resolve(emptyCollection())
        },
        earnPoints: () =>
          new Promise((resolve) => {
            confirm = () =>
              resolve({
                id: 't-1',
                kind: 'earn',
                externalReference: null,
                reason: null,
                insertedAt: '2026-12-04T10:00:00Z',
                entries: [],
                accounts: [{ currency: 'DEMO', balance: 150 }],
                points: [{ amount: 30, currency: 'DEMO' }],
                reverses: null,
              })
          }),
      }),
    )

    expect(await screen.findByRole('cell', { name: '120 DEMO' })).toBeInTheDocument()
    await screen.findByText('No transactions yet.')
    await user.type(screen.getByLabelText('Amount'), '30')
    await user.click(screen.getByRole('button', { name: 'Earn points' }))

    expect(screen.getByRole('cell', { name: '120 DEMO' })).toBeInTheDocument()
    expect(reads).toEqual({ wallets: 1, transactions: 1 })

    confirm!()

    await waitFor(() => expect(reads).toEqual({ wallets: 2, transactions: 2 }))
  })

  it('[FE_4_5] leaves balances and history untouched when a movement fails', async () => {
    const user = userEvent.setup()
    const wallet = { id: 'w-1', memberId: 'ada', accounts: [{ currency: 'DEMO', balance: 120 }] }
    const noPages = { first: null, prev: null, next: null, last: null }
    const reads = { wallets: 0, transactions: 0 }
    renderAt(
      '/partner/members/ada',
      partnerApi({
        getMember: () => Promise.resolve({ ...ada, wallets: [wallet] }),
        listMemberWallets: () => {
          reads.wallets++
          return Promise.resolve({ items: [wallet], total: 1, pages: noPages })
        },
        listWalletTransactions: () => {
          reads.transactions++
          return Promise.resolve(emptyCollection())
        },
        redeemPoints: () =>
          Promise.reject(
            new ApiError(422, [
              { status: 422, code: 'insufficient_balance', title: 'Unprocessable Content' },
            ]),
          ),
      }),
    )

    await screen.findByText('No transactions yet.')
    await user.click(screen.getByLabelText('Redeem'))
    await user.type(screen.getByLabelText('Amount'), '500')
    await user.click(screen.getByRole('button', { name: 'Redeem points' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('The wallet does not have enough points.')
    expect(screen.getByRole('cell', { name: '120 DEMO' })).toBeInTheDocument()
    expect(reads).toEqual({ wallets: 1, transactions: 1 })
  })

  it('[FE_4_6] opens the members page of the URL', async () => {
    const requested: (Page | undefined)[] = []
    renderAt(
      '/partner?page=2&size=10',
      partnerApi({
        listMembers: (page) => {
          requested.push(page)
          return Promise.resolve(emptyCollection<Member>())
        },
      }),
    )

    expect(await within(await membersList()).findByText('No members yet.')).toBeInTheDocument()
    expect(requested).toContainEqual({ number: 2, size: 10 })
  })

  it('[FE_5_3] shows a not-found page for an unknown URL', () => {
    renderAt('/nowhere', fakeApi())

    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Go to the start' })).toHaveAttribute('href', '/')
  })

  it('[FE_5_3] serves the sign-in page and offers it while signed out', async () => {
    renderAt('/sign-in', fakeApi({ getCurrentUser: signedOut }))

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/sign-in')
  })

  it('[FE_5_3] sends a visitor without a session from a section to the sign-in page', async () => {
    renderAt('/partner/members/ada', partnerApi({ getCurrentUser: signedOut }))

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Ada Lovelace' })).not.toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Sections' })).not.toBeInTheDocument()
  })

  it('[FE_5_3] sends a visitor without a session from the root URL to the sign-in page', async () => {
    renderAt('/', fakeApi({ getCurrentUser: signedOut }))

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
  })

  it('[FE_5_3] opens the Partner section to a partner user and lists it in the navigation', async () => {
    renderAt('/', fakeApi({ getCurrentUser: () => Promise.resolve(sessionWith(['partner_user'])) }))

    const nav = await screen.findByRole('navigation', { name: 'Sections' })
    expect(within(nav).getByRole('link', { name: 'Partner' })).toHaveAttribute('href', '/partner')
    expect(await screen.findByRole('heading', { name: 'Overview' })).toBeInTheDocument()
  })

  it('[FE_5_3] keeps a user without roles out of every section', async () => {
    const listMembers = vi.fn(() => Promise.resolve(emptyCollection<Member>()))
    renderAt('/partner', partnerApi({ getCurrentUser: () => Promise.resolve(sessionWith([])), listMembers }))

    expect(await screen.findByRole('heading', { name: 'Section not available' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Partner' })).not.toBeInTheDocument()
    expect(listMembers).not.toHaveBeenCalled()
  })

  it('[FE_5_3] tells a user without roles that no section is open to them', async () => {
    renderAt('/', fakeApi({ getCurrentUser: () => Promise.resolve(sessionWith([])) }))

    expect(await screen.findByText('Your user has no sections yet.')).toBeInTheDocument()
  })

  it('[FE_5_3] says so when the API cannot say who is signed in, without opening the section', async () => {
    renderAt(
      '/partner',
      partnerApi({
        getCurrentUser: () =>
          Promise.reject(new ApiError(500, [{ status: 500, code: 'internal_server_error', title: 'Error' }])),
      }),
    )

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not check your session')
    expect(screen.queryByRole('heading', { name: 'Overview' })).not.toBeInTheDocument()
  })

  it("[FE_5_5] offers a partner user the partner's API keys", async () => {
    const user = userEvent.setup()
    renderAt(
      '/partner',
      partnerApi({
        getCurrentUser: () => Promise.resolve(sessionWith(['partner_user'])),
        listMembers: () => Promise.resolve(emptyCollection()),
        listApiKeys: () => Promise.resolve([]),
      }),
    )

    const pages = await screen.findByRole('navigation', { name: 'Partner' })
    await user.click(within(pages).getByRole('link', { name: 'API keys' }))

    expect(await screen.findByRole('heading', { name: 'API keys' })).toBeInTheDocument()
    expect(await screen.findByText('No API keys yet.')).toBeInTheDocument()
  })

  it('[FE_5_6] sends a user whose session expires to the sign-in page', async () => {
    renderAt(
      '/partner',
      partnerApi({
        getCurrentUser: () => Promise.resolve(sessionWith(['partner_user'])),
        listMembers: () =>
          Promise.reject(
            new ApiError(401, [{ status: 401, code: 'unauthenticated', title: 'Unauthorized' }]),
          ),
      }),
    )

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(screen.queryByText(/answered 401/)).not.toBeInTheDocument()
  })

  it('[FE_5_6] sends a user whose session expires during a write to the sign-in page', async () => {
    const user = userEvent.setup()
    renderAt(
      '/partner',
      partnerApi({
        getCurrentUser: () => Promise.resolve(sessionWith(['partner_user'])),
        listMembers: () => Promise.resolve(emptyCollection()),
        enrolMember: () =>
          Promise.reject(
            new ApiError(401, [{ status: 401, code: 'unauthenticated', title: 'Unauthorized' }]),
          ),
      }),
    )

    await user.type(await screen.findByLabelText('Customer reference'), 'C-1')
    await user.type(screen.getByLabelText('Name'), 'Ada')
    await user.type(screen.getByLabelText('Email'), 'ada@example.com')
    await user.click(screen.getByRole('button', { name: 'Enrol customer' }))

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
  })

  it('[FE_6_1] shows the members', async () => {
    renderAt(
      '/partner',
      partnerApi({
        listMembers: () =>
          Promise.resolve({
            items: [{ id: 'ada', name: 'Ada Lovelace', email: 'ada@example.com', wallets: [] }],
            total: 1,
            pages: { first: null, prev: null, next: null, last: null },
          }),
      }),
    )

    expect(await screen.findByText('Ada Lovelace')).toBeInTheDocument()
  })

  it('[FE_6_1] opens the details of a selected member and goes back to the list', async () => {
    const user = userEvent.setup()
    const ada = { id: 'ada', name: 'Ada Lovelace', email: 'ada@example.com', wallets: [] }
    renderAt(
      '/partner',
      partnerApi({
        listMembers: () =>
          Promise.resolve({
            items: [ada],
            total: 1,
            pages: { first: null, prev: null, next: null, last: null },
          }),
        getMember: () => Promise.resolve(ada),
        listMemberWallets: () =>
          Promise.resolve({
            items: [],
            total: 0,
            pages: { first: null, prev: null, next: null, last: null },
          }),
      }),
    )

    await user.click(await screen.findByRole('button', { name: 'Ada Lovelace' }))

    expect(await screen.findByText('ada@example.com')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Members' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Back to members' }))

    expect(await screen.findByRole('heading', { name: 'Members' })).toBeInTheDocument()
  })

  it('[FE_6_1] reloads the members after a customer is enrolled', async () => {
    const user = userEvent.setup()
    const ada = { id: 'ada', name: 'Ada Lovelace', email: 'ada@example.com', wallets: [] }
    let created = false
    renderAt(
      '/partner',
      partnerApi({
        listMembers: () =>
          Promise.resolve({
            items: created ? [ada] : [],
            total: created ? 1 : 0,
            pages: { first: null, prev: null, next: null, last: null },
          }),
        enrolMember: () => {
          created = true
          return Promise.resolve(ada)
        },
      }),
    )

    expect(await within(await membersList()).findByText('No members yet.')).toBeInTheDocument()

    await user.type(screen.getByLabelText('Customer reference'), 'C-1')
    await user.type(screen.getByLabelText('Name'), 'Ada Lovelace')
    await user.type(screen.getByLabelText('Email'), 'ada@example.com')
    await user.click(screen.getByRole('button', { name: 'Enrol customer' }))

    expect(
      await within(await membersList()).findByRole('button', { name: 'Ada Lovelace' }),
    ).toBeInTheDocument()
  })

  it('[FE_6_1] opens the partner section from the root URL', async () => {
    renderAt(
      '/',
      fakeApi({
        getCurrentUser: () => Promise.resolve(sessionWith(['partner_user'])),
        listMembers: () => Promise.resolve(emptyCollection<Member>()),
      }),
    )

    expect(await screen.findByRole('heading', { name: 'Members' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Partner' })).toHaveAttribute('aria-current', 'page')
  })

  it('[FE_6_1] keeps a partner user out of the Operator section', async () => {
    const listAllPartners = vi.fn(() => Promise.resolve(emptyCollection<OperatorPartner>()))
    renderAt(
      '/operator',
      fakeApi({ getCurrentUser: () => Promise.resolve(sessionWith(['partner_user'])), listAllPartners }),
    )

    expect(await screen.findByRole('heading', { name: 'Section not available' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Operator' })).not.toBeInTheDocument()
    expect(listAllPartners).not.toHaveBeenCalled()
  })

  it('[FE_6_2] sends a visitor without a session from the Operator section to the sign-in page', async () => {
    renderAt('/operator/members', fakeApi({ getCurrentUser: signedOut }))

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
  })

  it('[FE_6_2] keeps a user without roles out of the Operator section', async () => {
    const listAllMembers = vi.fn(() => Promise.resolve(emptyCollection<OperatorMember>()))
    renderAt(
      '/operator/members',
      fakeApi({ getCurrentUser: () => Promise.resolve(sessionWith([])), listAllMembers }),
    )

    expect(await screen.findByRole('heading', { name: 'Section not available' })).toBeInTheDocument()
    expect(listAllMembers).not.toHaveBeenCalled()
  })

  it("[FE_6_2] reads the operator's page of members from the URL", async () => {
    const listAllMembers = vi.fn(() => Promise.resolve(emptyCollection<OperatorMember>()))
    renderAt('/operator/members?page=2&size=10', fakeApi({ listAllMembers }))

    expect(await screen.findByText('No members yet.')).toBeInTheDocument()
    expect(listAllMembers).toHaveBeenCalledWith({ number: 2, size: 10 }, {})
  })

  it('[FE_6_2] goes back to the partners from a partner opened by its URL', async () => {
    const user = userEvent.setup()
    renderAt(
      '/operator/partners/p-1',
      fakeApi({
        getAnyPartner: () => Promise.resolve({ id: 'p-1', name: 'Acme', memberCount: 0, programs: [] }),
      }),
    )

    await user.click(await screen.findByRole('button', { name: 'Back to partners' }))

    expect(await screen.findByRole('heading', { name: 'Partners' })).toBeInTheDocument()
  })

  it('[FE_6_2] sends an operator whose session expires in the Operator section to the sign-in page', async () => {
    renderAt(
      '/operator/partners',
      fakeApi({
        listAllPartners: () =>
          Promise.reject(
            new ApiError(401, [{ status: 401, code: 'unauthenticated', title: 'Unauthorized' }]),
          ),
      }),
    )

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
  })

  it('[FE_6_3] opens the details of a partner the operator onboards', async () => {
    const user = userEvent.setup()
    const globex = { id: 'p-2', name: 'Globex', memberCount: 0, programs: [] }
    renderAt(
      '/operator/partners',
      fakeApi({
        onboardPartner: () => Promise.resolve(globex),
        getAnyPartner: () => Promise.resolve(globex),
      }),
    )

    await user.type(await screen.findByLabelText('Partner name'), 'Globex')
    await user.type(screen.getByLabelText('Currency'), 'GLOB')
    await user.click(screen.getByRole('button', { name: 'Onboard partner' }))

    expect(await screen.findByRole('button', { name: 'Back to partners' })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Globex' })).toBeInTheDocument()
  })

  it("[FE_6_7] opens the ledger's reconciliation from the Operator section's navigation", async () => {
    const user = userEvent.setup()
    renderAt('/operator', fakeApi())

    const nav = await screen.findByRole('navigation', { name: 'Operator' })
    await user.click(within(nav).getByRole('link', { name: 'Reconciliation' }))

    const report = await screen.findByRole('region', { name: 'Reconciliation' })
    expect(await within(report).findByRole('status')).toHaveTextContent('The ledger is consistent')
  })

  it("[FE_6_8] opens the audit log from the Operator section's navigation, with its page in the URL", async () => {
    const user = userEvent.setup()
    const listAuditEntries = vi.fn(() => Promise.resolve(emptyCollection<AuditEntry>()))
    renderAt('/operator', fakeApi({ listAuditEntries }))

    const nav = await screen.findByRole('navigation', { name: 'Operator' })
    await user.click(within(nav).getByRole('link', { name: 'Audit log' }))

    expect(await screen.findByText('No actions yet.')).toBeInTheDocument()
    expect(listAuditEntries).toHaveBeenCalledWith(undefined, undefined)
  })

  it('[FE_6_9] keeps an operator out of the Partner section, which they reach by managing a partner', async () => {
    const listMembers = vi.fn(() => Promise.resolve(emptyCollection<Member>()))
    renderAt('/partner', fakeApi({ listMembers }))

    expect(await screen.findByRole('heading', { name: 'Section not available' })).toBeInTheDocument()
    const nav = screen.getByRole('navigation', { name: 'Sections' })
    expect(within(nav).queryByRole('link', { name: 'Partner' })).not.toBeInTheDocument()
    expect(listMembers).not.toHaveBeenCalled()
  })

  it("[FE_6_12] offers a partner user the partner's users", async () => {
    const user = userEvent.setup()
    renderAt(
      '/partner',
      partnerApi({
        getCurrentUser: () => Promise.resolve(sessionWith(['partner_user'])),
        listMembers: () => Promise.resolve(emptyCollection()),
        listPartnerUsers: () =>
          Promise.resolve([{ id: 'u-1', email: 'ada@acme.com', roles: ['partner_user'] }]),
      }),
    )

    const pages = await screen.findByRole('navigation', { name: 'Partner' })
    await user.click(within(pages).getByRole('link', { name: 'Users' }))

    expect(await screen.findByRole('heading', { name: 'Users' })).toBeInTheDocument()
    expect(await screen.findByText('ada@acme.com')).toBeInTheDocument()
  })

  it('[FE_6_12] lets an operator manage a partner, always saying which one, with its own data', async () => {
    const user = userEvent.setup()
    const acme = { id: 'p-1', name: 'Acme', memberCount: 1, programs: [] }
    const globex = { id: 'p-2', name: 'Globex', memberCount: 1, programs: [] }
    const grace: Member = { id: 'grace', name: 'Grace Hopper', email: 'grace@example.com', wallets: [] }
    const base = fakeApi({
      listAllPartners: () => Promise.resolve({ items: [acme, globex], total: 2, pages: noPages }),
      getAnyPartner: (id) => Promise.resolve(id === 'p-1' ? acme : globex),
    })
    const scoped = (member: Member) => ({
      ...base,
      listMembers: () => Promise.resolve({ items: [member], total: 1, pages: noPages }),
    })
    const forPartner = vi.fn((id: string) => scoped(id === 'p-1' ? ada : grace))
    renderAt('/operator/partners/p-1', { ...base, forPartner })

    await user.click(await screen.findByRole('button', { name: 'Manage as Acme' }))

    expect(await screen.findByText('Acting for Acme')).toBeInTheDocument()
    expect(within(await membersList()).getByText('Ada Lovelace')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'API keys' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Users' })).toBeInTheDocument()
    expect(forPartner).toHaveBeenCalledWith('p-1')

    await user.click(screen.getByRole('link', { name: 'Change partner' }))
    await user.click(await screen.findByRole('button', { name: 'Globex' }))
    await user.click(await screen.findByRole('button', { name: 'Manage as Globex' }))

    expect(await screen.findByText('Acting for Globex')).toBeInTheDocument()
    expect(within(await membersList()).getByText('Grace Hopper')).toBeInTheDocument()
    expect(screen.queryByText('Ada Lovelace')).not.toBeInTheDocument()
  })

  it('[FE_7_6] lets keyboard users skip to the page, past the header', async () => {
    const user = userEvent.setup()
    renderAt('/', fakeApi())

    await user.tab()
    const skip = screen.getByRole('link', { name: 'Skip to content' })
    expect(skip).toHaveFocus()
    expect(skip).toHaveAttribute('href', '#content')
    expect(screen.getByRole('main')).toHaveAttribute('id', 'content')
  })

  it('[FE_7_7] lays out a header with the logo, the sections, the theme, and the session, and the page in main', async () => {
    renderAt('/', fakeApi())

    const header = screen.getByRole('banner')
    const title = within(header).getByRole('heading', { level: 1, name: 'Loyalty Engine' })
    expect(within(title).getByRole('link', { name: 'Loyalty Engine' })).toHaveAttribute('href', '/')
    expect(within(header).getByRole('combobox', { name: 'Theme' })).toBeInTheDocument()
    expect(await within(header).findByRole('navigation', { name: 'Sections' })).toBeInTheDocument()
    expect(await within(header).findByText(/Signed in as/)).toBeInTheDocument()

    const main = screen.getByRole('main')
    expect(await within(main).findByRole('heading', { name: 'Programs' })).toBeInTheDocument()
    expect(within(main).queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
  })

  it('[FE_7_7] opens the Operator section to an operator from the root URL, without the Partner section', async () => {
    renderAt('/', fakeApi())

    const nav = await screen.findByRole('navigation', { name: 'Sections' })
    expect(
      within(nav)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Operator'])
    expect(await screen.findByRole('heading', { name: 'Programs' })).toBeInTheDocument()
    expect(within(nav).getByRole('link', { name: 'Operator' })).toHaveAttribute('aria-current', 'page')
  })

  it('[FE_7_7] opens the Operator section on the platform, whose programs open their partner, apart from the partners', async () => {
    const user = userEvent.setup()
    const acme = { id: 'p-1', name: 'Acme', memberCount: 0, programs: [] }
    const program = {
      partnerId: 'p-1',
      partnerName: 'Acme',
      name: 'Acme Points',
      currency: 'ACME',
      earned: 0,
      redeemed: 0,
      outstanding: 0,
    }
    renderAt(
      '/operator',
      fakeApi({
        getPlatformSummary: () => Promise.resolve({ partnerCount: 1, memberCount: 0, programs: [program] }),
        getAnyPartner: () => Promise.resolve(acme),
      }),
    )

    const nav = await screen.findByRole('navigation', { name: 'Operator' })
    expect(within(nav).getByRole('link', { name: 'Platform' })).toHaveAttribute('aria-current', 'page')
    expect(statsOf(await screen.findByRole('list', { name: 'Totals' }))).toEqual([
      ['Partners', '1'],
      ['Members', '0'],
    ])
    expect(screen.queryByRole('heading', { name: 'Partners' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Partner name')).not.toBeInTheDocument()

    await user.click(
      within(await screen.findByRole('table', { name: 'Programs' })).getByRole('button', { name: 'Acme' }),
    )
    expect(await screen.findByRole('heading', { name: 'Acme' })).toBeInTheDocument()

    await user.click(within(nav).getByRole('link', { name: 'Partners' }))
    expect(await screen.findByRole('heading', { name: 'Partners' })).toBeInTheDocument()
    expect(screen.getByLabelText('Partner name')).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Totals' })).not.toBeInTheDocument()
  })

  it('[FE_7_9] shows the API status', async () => {
    renderAt('/', fakeApi())

    expect(await screen.findByRole('img', { name: 'API available' })).toBeInTheDocument()
  })

  it('[FE_7_12] keeps the members page when going back from the details', async () => {
    const user = userEvent.setup()
    const member = (id: string, name: string) => ({ id, name, email: `${id}@example.com`, wallets: [] })
    const page = (number: number) => ({ number, size: 1 })
    renderAt(
      '/partner',
      partnerApi({
        listMembers: (requested) =>
          Promise.resolve(
            requested?.number === 2
              ? {
                  items: [member('alan', 'Alan Turing')],
                  total: 2,
                  pages: { first: page(1), prev: page(1), next: null, last: page(2) },
                }
              : {
                  items: [member('ada', 'Ada Lovelace')],
                  total: 2,
                  pages: { first: page(1), prev: null, next: page(2), last: page(2) },
                },
          ),
        getMember: () => Promise.resolve(member('alan', 'Alan Turing')),
        listMemberWallets: () =>
          Promise.resolve({
            items: [],
            total: 0,
            pages: { first: null, prev: null, next: null, last: null },
          }),
      }),
    )

    await user.click((await screen.findAllByRole('button', { name: 'Next page' }))[0]!)
    await user.click(await within(await membersList()).findByRole('button', { name: 'Alan Turing' }))
    await user.click(await screen.findByRole('button', { name: 'Back to members' }))

    expect(
      await within(await membersList()).findByRole('button', { name: 'Alan Turing' }),
    ).toBeInTheDocument()
    expect(screen.getAllByText('of 2')).toHaveLength(2)
    expect(screen.getAllByText('2 members')).toHaveLength(2)
    expect(screen.getAllByRole('spinbutton', { name: 'Page' })[0]).toHaveValue(2)
  })

  it("[FE_7_13] opens a member from the operator's members, and their partner from it", async () => {
    const user = userEvent.setup()
    const page = { first: null, prev: null, next: null, last: null }
    renderAt(
      '/operator/members',
      fakeApi({
        listAllMembers: () =>
          Promise.resolve({
            items: [{ id: 'm-1', email: 'ada@example.com', enrolments: [], wallets: [] }],
            total: 1,
            pages: page,
          }),
        getAnyMember: () =>
          Promise.resolve({
            id: 'm-1',
            email: 'ada@example.com',
            enrolments: [{ partnerId: 'p-1', partnerName: 'Acme', customerReference: 'C-1', name: 'Ada' }],
            wallets: [],
          }),
        getAnyPartner: () => Promise.resolve({ id: 'p-1', name: 'Acme', memberCount: 1, programs: [] }),
      }),
    )

    await user.click(await screen.findByRole('button', { name: 'ada@example.com' }))
    await user.click(await screen.findByRole('button', { name: 'Acme' }))

    expect(await screen.findByRole('heading', { name: 'Acme' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Manage as Acme' })).toBeInTheDocument()
  })

  it("[FE_7_14] keeps the operator's member search in the URL, from its first page", async () => {
    const user = userEvent.setup()
    const listAllMembers = vi.fn(() => Promise.resolve(emptyCollection<OperatorMember>()))
    const { container } = renderAt('/operator/members?email=ada&page=2&size=10', fakeApi({ listAllMembers }))

    expect(await screen.findByText('No member’s email contains “ada”.')).toBeInTheDocument()
    expect(listAllMembers).toHaveBeenCalledWith({ number: 2, size: 10 }, { email: 'ada' })

    const search = within(await sideColumn(container)).getByRole('searchbox', { name: 'Email' })
    await user.clear(search)
    await user.type(search, 'grace')
    await user.click(screen.getByRole('button', { name: 'Search' }))

    expect(await screen.findByText('No member’s email contains “grace”.')).toBeInTheDocument()
    expect(listAllMembers).toHaveBeenLastCalledWith(undefined, { email: 'grace' })
  })

  it("[FE_7_14] keeps the operator's partner filter in the URL with the search and the page", async () => {
    const user = userEvent.setup()
    const listAllMembers = vi.fn(() => Promise.resolve(emptyCollection<OperatorMember>()))
    const listAllPartners = () =>
      Promise.resolve({
        ...emptyCollection<OperatorPartner>(),
        items: [
          { id: 'p-1', name: 'Acme', memberCount: 0, programs: [] },
          { id: 'p-2', name: 'Globex', memberCount: 0, programs: [] },
        ],
        total: 2,
      })
    const { container } = renderAt(
      '/operator/members?email=ada&partner=p-1&page=2&size=10',
      fakeApi({ listAllMembers, listAllPartners }),
    )

    expect(await screen.findByText('No members match these filters.')).toBeInTheDocument()
    expect(listAllMembers).toHaveBeenCalledWith({ number: 2, size: 10 }, { email: 'ada', partnerId: 'p-1' })

    const partner = within(await sideColumn(container)).getByRole('combobox', { name: 'Partner' })
    await user.selectOptions(partner, await screen.findByRole('option', { name: 'Globex' }))
    expect(listAllMembers).toHaveBeenLastCalledWith(undefined, { email: 'ada', partnerId: 'p-2' })

    await user.selectOptions(partner, 'Every partner')
    expect(await screen.findByText('No member’s email contains “ada”.')).toBeInTheDocument()
    expect(listAllMembers).toHaveBeenLastCalledWith(undefined, { email: 'ada' })
  })
  it("[FE_7_16] lays out a partner's details as its transactions, a page at a time, beside its cards, opening its members, filtered by it, from its Members card", async () => {
    const user = userEvent.setup()
    const acme = { id: 'p-1', name: 'Acme', memberCount: 1, programs: [] }
    const listAllMembers = vi.fn(() => Promise.resolve(emptyCollection<OperatorMember>()))
    const base = fakeApi({
      listAllMembers,
      getAnyPartner: () => Promise.resolve(acme),
      getAnyMember: () =>
        Promise.resolve({ id: 'm-1', email: 'ada@example.com', enrolments: [], wallets: [] }),
    })
    const activity = {
      memberCount: 1,
      programs: [{ name: 'Acme Points', currency: 'ACME', earned: 30, redeemed: 0, outstanding: 30 }],
    }
    const transactions = {
      total: 1,
      pages: noPages,
      items: [
        {
          id: 't-1',
          kind: 'earn' as const,
          externalReference: null,
          reason: null,
          insertedAt: '2026-12-05T10:00:00Z',
          entries: [],
          accounts: [],
          points: [{ amount: 30, currency: 'ACME' }],
          reverses: null,
          member: { id: 'm-1', customerReference: 'A-1', name: 'Ada' },
        },
      ],
    }
    const listMembers = vi.fn(() => Promise.resolve(emptyCollection<Member>()))
    const listTransactions = vi.fn(() => Promise.resolve(transactions))
    const forPartner = vi.fn(() => ({
      ...base,
      getActivity: () => Promise.resolve(activity),
      listMembers,
      listTransactions,
    }))
    const { container } = renderAt('/operator/partners/p-1?transactions-page=2&transactions-size=10', {
      ...base,
      forPartner,
    })

    const side = await sideColumn(container)
    expect(await within(side).findByRole('list', { name: 'Acme Points (ACME)' })).toBeInTheDocument()
    expect(within(side).getByRole('list', { name: 'Totals' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Overview' })).not.toBeInTheDocument()
    expect(screen.queryByRole('table', { name: 'Points per program' })).not.toBeInTheDocument()
    expect(forPartner).toHaveBeenCalledWith('p-1')

    expect(screen.queryByRole('region', { name: 'Members' })).not.toBeInTheDocument()
    expect(listMembers).not.toHaveBeenCalled()
    expect(screen.queryByRole('heading', { name: 'Latest transactions' })).not.toBeInTheDocument()

    expect(listTransactions).toHaveBeenCalledWith({ number: 2, size: 10 })
    await user.click(
      within(await screen.findByRole('table', { name: 'Transactions' })).getAllByRole('button')[0]!,
    )

    expect(await screen.findByText('ada@example.com')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Back to members' }))

    await user.click(
      within(await screen.findByRole('list', { name: 'Totals' })).getByRole('button', {
        name: 'View members',
      }),
    )
    expect(await screen.findByRole('heading', { name: 'Members' })).toBeInTheDocument()
    expect(listAllMembers).toHaveBeenLastCalledWith(undefined, { partnerId: 'p-1' })
    expect(within(await sideColumn(container)).getByRole('combobox', { name: 'Partner' })).toHaveValue('p-1')
  })

  it('[FE_8_2] lets an operator manage the webhooks of the partner it acts for, showing a secret only once', async () => {
    const user = userEvent.setup()
    const acme = { id: 'p-1', name: 'Acme', memberCount: 1, programs: [] }
    const base = fakeApi({ getAnyPartner: () => Promise.resolve(acme) })
    const endpoint = {
      id: 'p-1',
      url: 'https://acme.example/hooks',
      enabled: true,
      demoReceiver: false,
      demoFailureRate: 0,
      insertedAt: '2026-12-08T10:00:00Z',
      updatedAt: '2026-12-08T10:00:00Z',
      secret: null,
    }
    const getWebhookEndpoint = vi.fn(() => Promise.resolve(endpoint))
    const rotateWebhookSecret = vi.fn(() => Promise.resolve({ ...endpoint, secret: 'whsec_acme' }))
    const scoped: ApiClient = {
      ...base,
      listMembers: () => Promise.resolve(emptyCollection()),
      listPartnerUsers: () => Promise.resolve([]),
      getWebhookEndpoint,
      rotateWebhookSecret,
      listWebhookEvents: () => Promise.resolve(emptyCollection()),
    }
    const forPartner = vi.fn(() => scoped)
    renderAt('/operator/partners/p-1', { ...base, forPartner })

    await user.click(await screen.findByRole('button', { name: 'Manage as Acme' }))
    await user.click(await screen.findByRole('link', { name: 'Webhooks' }))

    expect(await screen.findByLabelText('Endpoint URL')).toHaveValue('https://acme.example/hooks')
    expect(forPartner).toHaveBeenCalledWith('p-1')
    expect(getWebhookEndpoint).toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Rotate secret' }))
    await user.click(screen.getByRole('button', { name: 'Yes, rotate the secret' }))
    expect(await screen.findByText('whsec_acme')).toBeInTheDocument()

    // Leaving the view forgets the secret: the cache never held it.
    await user.click(screen.getByRole('link', { name: 'Users' }))
    await user.click(await screen.findByRole('link', { name: 'Webhooks' }))
    expect(await screen.findByLabelText('Endpoint URL')).toBeInTheDocument()
    expect(screen.queryByText('whsec_acme')).not.toBeInTheDocument()
    expect(rotateWebhookSecret).toHaveBeenCalledOnce()
  })

  it("[FE_8_4] resets the managed partner's views when the operator goes straight to another partner", async () => {
    const user = userEvent.setup()
    const partners = { 'p-1': 'Acme', 'p-2': 'Globex' } as Record<string, string>
    const base = fakeApi({
      getAnyPartner: (id) => Promise.resolve({ id, name: partners[id] ?? id, memberCount: 0, programs: [] }),
    })
    const endpointOf = (id: string) => ({
      id,
      url: `https://${id}.example/hooks`,
      enabled: true,
      demoReceiver: false,
      demoFailureRate: 0,
      insertedAt: '2026-12-08T10:00:00Z',
      updatedAt: '2026-12-08T10:00:00Z',
      secret: null,
    })
    const forPartner = vi.fn(
      (id: string): ApiClient => ({
        ...base,
        getWebhookEndpoint: () => Promise.resolve(endpointOf(id)),
        listWebhookEvents: () => Promise.resolve(emptyCollection()),
      }),
    )
    renderWithQueries(
      <MemoryRouter initialEntries={['/operator/partners/p-2/manage/webhooks']}>
        <GoToManaged id="p-1" name="Acme" />
        <GoToManaged id="p-2" name="Globex" />
        <App api={{ ...base, forPartner }} />
      </MemoryRouter>,
    )

    // Globex's endpoint is cached, so coming back to it shows it at once.
    expect(await screen.findByLabelText('Endpoint URL')).toHaveValue('https://p-2.example/hooks')
    await user.click(screen.getByRole('button', { name: 'Go to Acme' }))
    expect(await screen.findByText('Acting for Acme')).toBeInTheDocument()

    await waitFor(() =>
      expect(screen.getByLabelText('Endpoint URL')).toHaveValue('https://p-1.example/hooks'),
    )
    const acmeUrl = screen.getByLabelText('Endpoint URL')
    await user.clear(acmeUrl)
    await user.type(acmeUrl, 'https://unsaved.example/acme')

    await user.click(screen.getByRole('button', { name: 'Go to Globex' }))

    expect(await screen.findByText('Acting for Globex')).toBeInTheDocument()
    await waitFor(() =>
      expect(screen.getByLabelText('Endpoint URL')).toHaveValue('https://p-2.example/hooks'),
    )
    expect(screen.queryByDisplayValue('https://unsaved.example/acme')).not.toBeInTheDocument()
  })

  it("[FE_8_10] opens a partner's audit log from its details, and every partner's again", async () => {
    const user = userEvent.setup()
    const listAuditEntries = vi.fn(() => Promise.resolve(emptyCollection<AuditEntry>()))
    const getAnyPartner = () => Promise.resolve({ id: 'p-1', name: 'Acme', memberCount: 0, programs: [] })
    const listAllPartners = () =>
      Promise.resolve({
        ...emptyCollection<OperatorPartner>(),
        items: [{ id: 'p-1', name: 'Acme', memberCount: 0, programs: [] }],
        total: 1,
      })
    renderAt('/operator/partners/p-1', fakeApi({ listAuditEntries, getAnyPartner, listAllPartners }))

    await user.click(await screen.findByRole('button', { name: 'Audit log' }))
    const partner = await within(
      await screen.findByRole('region', { name: 'Filter the audit log' }),
    ).findByRole('combobox', {
      name: 'Partner',
    })
    await screen.findByRole('option', { name: 'Acme' })
    expect(partner).toHaveValue('p-1')
    expect(listAuditEntries).toHaveBeenCalledWith(undefined, 'p-1')

    await user.selectOptions(partner, 'Every partner')
    expect(partner).toHaveValue('')
    expect(listAuditEntries).toHaveBeenLastCalledWith(undefined, undefined)
  })

  it("[FE_8_17] links every page's header to the project's GitHub repository, before the API status, in a new tab", async () => {
    renderAt('/', fakeApi())

    const header = screen.getByRole('banner')
    const repo = within(header).getByRole('link', { name: 'Repo GitHub' })
    expect(repo).toHaveAttribute('href', 'https://github.com/tolbier/loyalty-engine-api')
    expect(repo).toHaveAttribute('target', '_blank')
    expect(repo).toHaveAttribute('rel', 'noreferrer')
    expect(repo.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    const status = await within(header).findByRole('img', { name: 'API available' })
    expect(repo.compareDocumentPosition(status) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it("[FE_8_18] opens the operators from the Operator section's navigation, marking the signed-in one", async () => {
    const user = userEvent.setup()
    const { user: me } = sessionWith(['operator'])
    const operator = (id: string, email: string) => ({
      id,
      email,
      status: 'active' as const,
      lastSignedInAt: null,
      insertedAt: '2026-12-01T09:00:00Z',
    })
    renderAt(
      '/operator',
      fakeApi({
        listOperators: () =>
          Promise.resolve([operator(me.id, me.email), operator('op-2', 'kim@example.com')]),
      }),
    )

    const nav = await screen.findByRole('navigation', { name: 'Operator' })
    await user.click(within(nav).getByRole('link', { name: 'Operators' }))

    const table = await screen.findByRole('table', { name: 'Operators' })
    expect(within(table).getAllByRole('row')[1]).toHaveTextContent('You')
    expect(within(table).getByRole('button', { name: 'Revoke kim@example.com' })).toBeInTheDocument()
  })

  it('[FE_9_2] opens the Wallet section to a member from the root URL, with their own balances and history', async () => {
    const listOwnMovements = vi.fn(() => Promise.resolve(emptyCollection<MemberMovement>()))
    const { container } = renderAt('/', memberApi({ listOwnMovements }))

    expect(await screen.findByRole('heading', { name: 'Balances' })).toBeInTheDocument()
    const nav = screen.getByRole('navigation', { name: 'Sections' })
    expect(
      within(nav)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Wallet'])
    expect(await screen.findByText('40 ACME')).toBeInTheDocument()
    expect(await screen.findByText('No movements yet.')).toBeInTheDocument()
    expect(within(await sideColumn(container)).getByRole('heading', { name: 'Balances' })).toBeInTheDocument()
    expect(listOwnMovements).toHaveBeenCalledWith(undefined)
  })

  it("[FE_9_2] keeps the Wallet's history page in the URL", async () => {
    const listOwnMovements = vi.fn(() => Promise.resolve(emptyCollection<MemberMovement>()))
    renderAt('/wallet?page=2&size=5', memberApi({ listOwnMovements }))

    await waitFor(() => expect(listOwnMovements).toHaveBeenCalledWith({ number: 2, size: 5 }))
  })

  it('[FE_9_2] keeps a user who is not a member out of the Wallet section, without loading anything of a member', async () => {
    const listOwnAccounts = vi.fn(() => Promise.resolve<MemberAccount[]>([]))
    const listOwnMovements = vi.fn(() => Promise.resolve(emptyCollection<MemberMovement>()))
    renderAt('/wallet', partnerApi({ listOwnAccounts, listOwnMovements }))

    expect(await screen.findByRole('heading', { name: 'Section not available' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Wallet' })).not.toBeInTheDocument()
    expect(listOwnAccounts).not.toHaveBeenCalled()
    expect(listOwnMovements).not.toHaveBeenCalled()
  })

  it('[FE_9_2] shows both sections to an operator who is also a member', async () => {
    renderAt(
      '/wallet',
      memberApi({ getCurrentUser: () => Promise.resolve(sessionWith(['operator', 'member'])) }),
    )

    expect(await screen.findByRole('heading', { name: 'Balances' })).toBeInTheDocument()
    const nav = screen.getByRole('navigation', { name: 'Sections' })
    expect(
      within(nav)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Operator', 'Wallet'])
  })

  it('[FE_9_3] opens the email verification page without a session, outside every section', async () => {
    const verifyEmail = vi.fn(() => Promise.resolve())
    renderAt('/verify-email#token=secret-1', fakeApi({ getCurrentUser: signedOut, verifyEmail }))

    expect(await screen.findByText(/Your email is verified\./)).toBeInTheDocument()
    expect(verifyEmail).toHaveBeenCalledWith('secret-1')
  })

  it("[FE_9_3] adds another email from the member's wallet", async () => {
    const user = userEvent.setup()
    const addOwnEmail = vi.fn(() => Promise.resolve())
    const { container } = renderAt('/wallet', memberApi({ addOwnEmail }))

    const side = within(await sideColumn(container))
    await user.type(await side.findByLabelText('Email'), 'ada@work.example')
    await user.click(side.getByRole('button', { name: 'Send verification link' }))

    expect(addOwnEmail).toHaveBeenCalledWith('ada@work.example')
  })

  it('[FE_10_1] lists a page of the imports from the URL, and the first one after an upload', async () => {
    const user = userEvent.setup()
    const uploaded = {
      id: 'i-1',
      status: 'processing' as const,
      totalRows: 1,
      pendingRows: 1,
      appliedRows: 0,
      failedRows: 0,
      insertedAt: '2026-12-10T10:00:00Z',
    }
    const listImports = vi.fn((_page?: Page) => Promise.resolve(emptyCollection<Import>()))
    renderAt(
      '/partner/imports?page=3&size=5',
      partnerApi({ listImports, uploadImport: () => Promise.resolve(uploaded) }),
    )

    await waitFor(() => expect(listImports).toHaveBeenLastCalledWith({ number: 3, size: 5 }))
    await user.upload(screen.getByLabelText('File'), new File(['{}'], 'customers.jsonl'))
    await user.click(screen.getByRole('button', { name: 'Upload' }))

    expect(await screen.findByText(/Uploaded customers.jsonl, with 1 row/)).toBeInTheDocument()
    await waitFor(() => expect(listImports).toHaveBeenLastCalledWith(undefined))
  })

  it('[FE_10_1] lets an operator import a file for the partner it acts for', async () => {
    const user = userEvent.setup()
    const acme = { id: 'p-1', name: 'Acme', memberCount: 1, programs: [] }
    const base = fakeApi({ getAnyPartner: () => Promise.resolve(acme) })
    const listImports = vi.fn(() => Promise.resolve(emptyCollection<Import>()))
    const scoped: ApiClient = {
      ...base,
      listMembers: () => Promise.resolve(emptyCollection()),
      listImports,
    }
    const forPartner = vi.fn(() => scoped)
    renderAt('/operator/partners/p-1', { ...base, forPartner })

    await user.click(await screen.findByRole('button', { name: 'Manage as Acme' }))
    await user.click(await screen.findByRole('link', { name: 'Imports' }))

    expect(await screen.findByText('No imports yet.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Upload' })).toBeInTheDocument()
    expect(forPartner).toHaveBeenCalledWith('p-1')
    expect(listImports).toHaveBeenCalled()
  })

  it('[FE_10_2] opens an import from the list, keeps its rows in the URL, and goes back to the list page', async () => {
    const user = userEvent.setup()
    const done: Import = {
      id: 'i-1',
      status: 'completed',
      totalRows: 1,
      pendingRows: 0,
      appliedRows: 1,
      failedRows: 0,
      insertedAt: '2026-12-10T10:00:00Z',
    }
    const listImports = vi.fn((_page?: Page) => Promise.resolve({ items: [done], total: 1, pages: noPages }))
    const listImportRows = vi.fn((_id: string, _status?: ImportRowStatus, _page?: Page) =>
      Promise.resolve(emptyCollection<ImportRow>()),
    )
    renderAt(
      '/partner/imports?page=2&size=5',
      partnerApi({ listImports, getImport: () => Promise.resolve(done), listImportRows }),
    )

    const table = await screen.findByRole('table', { name: 'Imports' })
    await user.click(within(table).getByRole('link'))

    expect(await screen.findByText('Completed.')).toBeInTheDocument()
    await user.selectOptions(await screen.findByLabelText('Status'), 'Failed')
    await waitFor(() => expect(listImportRows).toHaveBeenLastCalledWith('i-1', 'failed', undefined))

    // Choosing rows leaves no step behind, so going back leaves the import.
    await user.click(screen.getByRole('button', { name: 'Back to imports' }))
    expect(await screen.findByRole('table', { name: 'Imports' })).toBeInTheDocument()
    expect(listImports).toHaveBeenLastCalledWith({ number: 2, size: 5 })
  })

  it("[FE_10_2] opens an import's rows by their URL, and goes back to the imports", async () => {
    const user = userEvent.setup()
    const listImports = vi.fn((_page?: Page) => Promise.resolve(emptyCollection<Import>()))
    const done: Import = {
      id: 'i-1',
      status: 'completed',
      totalRows: 9,
      pendingRows: 0,
      appliedRows: 0,
      failedRows: 9,
      insertedAt: '2026-12-10T10:00:00Z',
    }
    const listImportRows = vi.fn((_id: string, _status?: ImportRowStatus, _page?: Page) =>
      Promise.resolve(emptyCollection<ImportRow>()),
    )
    renderAt(
      '/partner/imports/i-1?status=all&page=2&size=5',
      partnerApi({ getImport: () => Promise.resolve(done), listImportRows, listImports }),
    )

    await waitFor(() =>
      expect(listImportRows).toHaveBeenLastCalledWith('i-1', undefined, { number: 2, size: 5 }),
    )
    await user.selectOptions(await screen.findByLabelText('Status'), 'Failed')
    await user.click(screen.getByRole('button', { name: 'Back to imports' }))
    expect(await screen.findByText('No imports yet.')).toBeInTheDocument()
  })

  const views: [path: string, heading: string, api: () => ApiClient][] = [
    ['/operator', 'Programs', () => fakeApi()],
    ['/operator/partners', 'Partners', () => fakeApi()],
    ['/operator/members', 'Members', () => fakeApi()],
    ['/operator/audit', 'Audit log', () => fakeApi()],
    ['/operator/reconciliation', 'Reconciliation', () => fakeApi()],
    ['/partner', 'Overview', () => partnerApi({ listMembers: () => Promise.resolve(emptyCollection()) })],
    ['/partner/api-keys', 'API keys', () => partnerApi({ listApiKeys: () => Promise.resolve([]) })],
    ['/partner/api-keys/new', 'Create an API key', () => partnerApi()],
    ['/partner/api-keys/help', 'Calling the partner API', () => partnerApi()],
    ['/partner/users', 'Users', () => partnerApi({ listPartnerUsers: () => Promise.resolve([]) })],
    [
      '/partner/webhooks',
      'Webhooks',
      () =>
        partnerApi({
          getWebhookEndpoint: () =>
            Promise.resolve({
              id: 'p-1',
              url: 'http://api.test/api/demo/webhook-receiver/p-1',
              enabled: true,
              demoReceiver: true,
              demoFailureRate: 0,
              insertedAt: '2026-12-08T10:00:00Z',
              updatedAt: '2026-12-08T10:00:00Z',
              secret: null,
            }),
          listDemoDeliveries: () => Promise.resolve([]),
          listWebhookEvents: () => Promise.resolve(emptyCollection()),
        }),
    ],
    [
      '/partner/imports',
      'Imports',
      () => partnerApi({ listImports: () => Promise.resolve(emptyCollection()) }),
    ],
    [
      '/partner/imports/i-1',
      'Rows',
      () =>
        partnerApi({
          getImport: () =>
            Promise.resolve({
              id: 'i-1',
              status: 'completed' as const,
              totalRows: 1,
              pendingRows: 0,
              appliedRows: 0,
              failedRows: 1,
              insertedAt: '2026-12-10T10:00:00Z',
            }),
          listImportRows: () =>
            Promise.resolve({
              items: [
                {
                  id: 'i-1:1',
                  line: 1,
                  record: 'customer' as const,
                  customerReference: 'C-1',
                  data: { name: null, email: null },
                  status: 'failed' as const,
                  reason: 'name_required',
                  transactionId: null,
                },
              ],
              total: 1,
              pages: noPages,
            }),
        }),
    ],
    ['/wallet', 'Balances', () => memberApi()],
    ['/verify-email', 'Verify your email', () => fakeApi({ getCurrentUser: signedOut })],
    ['/sign-in', 'Sign in', () => fakeApi({ getCurrentUser: signedOut })],
  ]

  it.each(views)('[FE_7_6] passes the automated accessibility checks at %s', async (path, heading, api) => {
    const { container } = renderAt(path, api())

    await screen.findByRole('heading', { name: heading })
    await waitFor(() => expect(screen.queryByText(/Loading|Checking/)).not.toBeInTheDocument())
    expect(await axeViolations(container)).toEqual([])
  })

  it("[FE_7_10] lays out the operator's partners with the list in the body and the onboarding beside it", async () => {
    const { container } = renderAt('/operator/partners', fakeApi())

    await screen.findByText('No partners yet.')
    const side = container.querySelector('.page__side') as HTMLElement
    expect(within(side).getByLabelText('Partner name')).toBeInTheDocument()
    expect(
      within(container.querySelector('.page__body') as HTMLElement).getByText('No partners yet.'),
    ).toBeInTheDocument()
  })

  it('[FE_7_10] lays out the platform with its programs in the body and its totals beside them', async () => {
    const { container } = renderAt('/operator', fakeApi())

    await screen.findByRole('heading', { name: 'Programs' })
    expect(
      within(container.querySelector('.page__side') as HTMLElement).getByRole('list', { name: 'Totals' }),
    ).toBeInTheDocument()
  })

  it("[FE_7_15] lays out the partner's transactions and members, each with its own page, in the body and the overview and enrolment beside them", async () => {
    const listMembers = vi.fn(() => Promise.resolve(emptyCollection<Member>()))
    const listTransactions = vi.fn(() => Promise.resolve(emptyCollection<PartnerTransaction>()))
    const { container } = renderAt(
      '/partner?page=3&size=5&transactions-page=2&transactions-size=10',
      partnerApi({ listMembers, listTransactions }),
    )

    await screen.findByText('No members yet.')
    expect(await screen.findByText('No transactions yet.')).toBeInTheDocument()
    expect(listMembers).toHaveBeenCalledWith({ number: 3, size: 5 })
    expect(listTransactions).toHaveBeenCalledWith({ number: 2, size: 10 })
    const side = container.querySelector('.page__side') as HTMLElement
    const body = container.querySelector('.page__body') as HTMLElement
    expect(within(side).getByLabelText('Customer reference')).toBeInTheDocument()
    expect(within(side).getByRole('heading', { name: 'Overview' })).toBeInTheDocument()
    expect(within(body).getByRole('heading', { name: 'Members' })).toBeInTheDocument()
    expect(within(body).getByRole('heading', { name: 'Transactions' })).toBeInTheDocument()
  })
})
