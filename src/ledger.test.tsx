import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { App } from './App.tsx'
import { createApiClient } from './api/client.ts'
import { renderWithQueries } from './test/renderWithQueries.tsx'

const JSON_API = 'application/vnd.api+json'
const onePage = (path: string) => {
  const page = `${path}?page[number]=1&page[size]=20`
  return { first: page, prev: null, next: null, last: page }
}

type Stored = { fingerprint: string; status: number; body: unknown }

/**
 * An in-memory API over HTTP for one member with one wallet, applying the
 * real API's idempotency rule (its D28): a repeated key with the same request
 * replays the stored answer, and with another request answers 422.
 */
function ledgerApi({ balance = 120 } = {}) {
  const state = { balance, transactions: [] as Record<string, unknown>[], applied: 0 }
  const keys = new Map<string, Stored>()
  const requests: { method: string; path: string; key: string | null }[] = []
  let dropNextResponse = false

  const account = () => ({
    type: 'accounts',
    id: 'a-1',
    attributes: { currency: 'DEMO', balance: state.balance },
    relationships: { wallet: { data: { type: 'wallets', id: 'w-1' } } },
  })
  const wallet = {
    type: 'wallets',
    id: 'w-1',
    relationships: {
      member: { data: { type: 'members', id: 'ada' } },
      accounts: { data: [{ type: 'accounts', id: 'a-1' }] },
    },
    links: { self: '/api/v1/wallets/w-1' },
  }
  const member = {
    type: 'members',
    id: 'ada',
    attributes: { name: 'Ada Lovelace', email: 'ada@example.com' },
    relationships: { wallets: { data: [{ type: 'wallets', id: 'w-1' }] } },
    links: { self: '/api/v1/members/ada' },
  }
  const error = (status: number, code: string) => ({
    status,
    body: { errors: [{ status: String(status), code, title: 'Unprocessable Content' }] },
  })

  function move(kind: 'earn' | 'redeem', amount: number): { status: number; body: unknown } {
    const signed = kind === 'earn' ? amount : -amount
    if (state.balance + signed < 0) return error(422, 'insufficient_balance')
    state.balance += signed
    state.applied++
    const transaction = {
      type: 'transactions',
      id: `t-${state.transactions.length + 1}`,
      attributes: {
        kind,
        externalReference: null,
        reason: null,
        insertedAt: '2026-12-04T10:00:00Z',
        entries: [
          { account: 'a-pool', amount: -signed, currency: 'DEMO' },
          { account: 'a-1', amount: signed, currency: 'DEMO' },
        ],
      },
      relationships: { accounts: { data: [{ type: 'accounts', id: 'a-1' }] }, reverses: { data: null } },
      links: { self: `/api/v1/transactions/t-${state.transactions.length + 1}` },
    }
    state.transactions.unshift(transaction)
    return { status: 201, body: { data: transaction, included: [account()] } }
  }

  function answer(method: string, path: string, key: string | null, body: string | undefined) {
    if (path === '/api/health') return { status: 200, body: { meta: { status: 'ok' } } }
    if (path === '/api/v1/settings') {
      const attributes = { imports: { maxBytes: 10_000_000, maxLines: 50_000 }, pagination: { maxSize: 100 } }
      return { status: 200, body: { data: { type: 'settings', id: 'current', attributes } } }
    }
    if (path === '/api/v1/me') {
      const user = {
        type: 'users',
        id: 'u-1',
        attributes: { email: 'grace@example.com', roles: ['partner_user'] },
      }
      return { status: 200, body: { data: user, meta: { csrfToken: 'csrf-1' } } }
    }
    if (path === '/api/v1/members/ada')
      return { status: 200, body: { data: member, included: [wallet, account()] } }
    if (path === '/api/v1/programs') {
      return {
        status: 200,
        body: {
          data: [{ type: 'programs', id: 'p-1', attributes: { name: 'Demo Points', currency: 'DEMO' } }],
          links: onePage('/api/v1/programs'),
          meta: { total: 1 },
        },
      }
    }
    if (path === '/api/v1/members/ada/wallets') {
      const self = '/api/v1/members/ada/wallets'
      return {
        status: 200,
        body: { data: [wallet], included: [account()], links: onePage(self), meta: { total: 1 } },
      }
    }
    if (path === '/api/v1/wallets/w-1/transactions') {
      const self = '/api/v1/wallets/w-1/transactions'
      return {
        status: 200,
        body: {
          data: state.transactions,
          included: [account()],
          links: onePage(self),
          meta: { total: state.transactions.length },
        },
      }
    }
    const action = path.match(/^\/api\/v1\/wallets\/w-1\/(earn|redeem)$/)?.[1] as
      | 'earn'
      | 'redeem'
      | undefined
    if (method === 'POST' && action) {
      if (!key) return error(400, 'idempotency_key_missing')
      const fingerprint = `${path} ${body}`
      const stored = keys.get(key)
      if (stored) return stored.fingerprint === fingerprint ? stored : error(422, 'idempotency_key_reused')
      const result = move(action, JSON.parse(body ?? '{}').data.attributes.amount)
      if (result.status === 201) keys.set(key, { fingerprint, ...result })
      return result
    }
    return error(404, 'not_found')
  }

  const fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = new URL(String(input))
    const method = init?.method ?? 'GET'
    const key = new Headers(init?.headers).get('Idempotency-Key')
    requests.push({ method, path: url.pathname, key })
    const { status, body } = answer(method, url.pathname, key, init?.body as string | undefined)
    if (method === 'POST' && dropNextResponse) {
      // The API applied the request, but its answer never reaches the client.
      dropNextResponse = false
      throw new TypeError('Failed to fetch')
    }
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': JSON_API } })
  }

  return {
    api: createApiClient({ baseUrl: 'http://api.test', fetch }),
    state,
    requests,
    posts: () => requests.filter((r) => r.method === 'POST'),
    dropNextResponse: () => {
      dropNextResponse = true
    },
  }
}

/** The points form, apart from the API status that also has a status role. */
const pointsForm = () => screen.getByRole('region', { name: 'Earn or redeem points' })

/**
 * The first render mounts the whole app: some 15 ms alone, but up to half a
 * second when other suites load the machine, near the default wait of 1
 * second. Only this wait is longer: the fake API answers at once, so a
 * longer wait hides no slow request, and the later waits keep the default.
 */
const FIRST_RENDER = { timeout: 5_000 }

async function openAda(api: ReturnType<typeof ledgerApi>['api']) {
  const user = userEvent.setup()
  renderWithQueries(
    <MemoryRouter initialEntries={['/partner/members/ada']}>
      <App api={api} />
    </MemoryRouter>,
  )
  await screen.findByRole('heading', { name: 'Ada Lovelace' }, FIRST_RENDER)
  await screen.findByLabelText('Program', {}, FIRST_RENDER)
  const move = async (action: 'Earn' | 'Redeem', amount: string) => {
    await user.click(screen.getByLabelText(action))
    await user.clear(screen.getByLabelText('Amount'))
    await user.type(screen.getByLabelText('Amount'), amount)
    await user.click(screen.getByRole('button', { name: `${action} points` }))
  }
  const balance = () => screen.findByRole('cell', { name: /DEMO$/ })
  return { user, move, balance }
}

describe('the ledger views against an API over HTTP', () => {
  it('[FE_4_7] [success] earns and redeems, showing the balances the API confirms', async () => {
    const server = ledgerApi()
    const { move } = await openAda(server.api)

    await move('Earn', '30')
    expect(await within(pointsForm()).findByRole('status')).toHaveTextContent(
      'Earned 30 DEMO. Balance: 150 DEMO.',
    )
    await move('Redeem', '50')
    expect(await within(pointsForm()).findByRole('status')).toHaveTextContent(
      'Redeemed 50 DEMO. Balance: 100 DEMO.',
    )

    expect(await screen.findByRole('cell', { name: '100 DEMO' })).toBeInTheDocument()
    const history = await screen.findByRole('table', { name: 'Transactions' })
    expect(await within(history).findByText('-50 DEMO')).toBeInTheDocument()
    expect(within(history).getByText('+30 DEMO')).toBeInTheDocument()
  })

  it('[FE_4_7] [validation] sends nothing for an amount that is not a positive integer', async () => {
    const server = ledgerApi()
    const { move } = await openAda(server.api)

    await move('Earn', '1.5')

    expect(screen.getByText('Enter a positive whole number of points.')).toBeInTheDocument()
    expect(server.posts()).toEqual([])
  })

  it('[FE_4_7] [insufficient balance] shows the error and keeps the balance', async () => {
    const server = ledgerApi({ balance: 20 })
    const { move } = await openAda(server.api)

    await move('Redeem', '50')

    expect(await within(pointsForm()).findByRole('alert')).toHaveTextContent(
      'The wallet does not have enough points.',
    )
    expect(screen.getByRole('cell', { name: '20 DEMO' })).toBeInTheDocument()
    expect(server.state.balance).toBe(20)
  })

  it('[FE_4_7] [network failure, retry] applies a lost earn once when the user retries with the same key', async () => {
    const server = ledgerApi()
    const { user, move } = await openAda(server.api)

    server.dropNextResponse()
    await move('Earn', '30')
    expect(await within(pointsForm()).findByRole('alert')).toHaveTextContent('the API could not be reached')
    expect(screen.getByRole('cell', { name: '120 DEMO' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Earn points' }))

    expect(await within(pointsForm()).findByRole('status')).toHaveTextContent('Balance: 150 DEMO.')
    const [lost, retry] = server.posts()
    expect(retry!.key).toBe(lost!.key)
    expect(server.state.applied).toBe(1)
    expect(await screen.findByRole('cell', { name: '150 DEMO' })).toBeInTheDocument()
  })

  it('[FE_4_7] [new intent] sends a new key for the next movement after a success', async () => {
    const server = ledgerApi()
    const { move } = await openAda(server.api)

    await move('Earn', '30')
    await within(pointsForm()).findByRole('status')
    await move('Earn', '30')
    await within(pointsForm()).findByText('Earned 30 DEMO. Balance: 180 DEMO.')

    const [first, second] = server.posts()
    expect(second!.key).not.toBe(first!.key)
    expect(server.state.applied).toBe(2)
  })
})
