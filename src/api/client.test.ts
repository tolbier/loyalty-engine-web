import { describe, expect, it, vi } from 'vitest'
import { createApiClient } from './client.ts'
import { ApiError, NetworkError, ResponseFormatError } from './errors.ts'

const JSON_API = 'application/vnd.api+json'

function jsonApiResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': JSON_API },
  })
}

function clientReturning(response: Response | Error) {
  const fetch = vi.fn<typeof globalThis.fetch>(() =>
    response instanceof Error ? Promise.reject(response) : Promise.resolve(response),
  )
  return { api: createApiClient({ baseUrl: 'http://api.test', fetch }), fetch }
}

const adaResource = {
  type: 'members',
  id: 'm-1',
  attributes: { name: 'Ada Lovelace', email: 'ada@example.com' },
  relationships: {
    wallets: {
      data: [{ type: 'wallets', id: 'w-1' }],
      links: { related: '/api/v1/members/m-1/wallets' },
    },
  },
  links: { self: '/api/v1/members/m-1' },
}

const adaWallet = {
  type: 'wallets',
  id: 'w-1',
  relationships: {
    member: { data: { type: 'members', id: 'm-1' } },
    accounts: { data: [{ type: 'accounts', id: 'a-1' }] },
  },
  links: { self: '/api/v1/wallets/w-1' },
}

const adaAccount = {
  type: 'accounts',
  id: 'a-1',
  attributes: { currency: 'ACME', balance: 120 },
  relationships: { wallet: { data: { type: 'wallets', id: 'w-1' } } },
}

const ada = {
  id: 'm-1',
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  wallets: [{ id: 'w-1', memberId: 'm-1', accounts: [{ currency: 'ACME', balance: 120 }] }],
}

describe('getMember', () => {
  it('parses the member document, with its included wallets, into a typed member', async () => {
    const { api, fetch } = clientReturning(
      jsonApiResponse(200, { data: adaResource, included: [adaWallet, adaAccount] }),
    )

    await expect(api.getMember('m-1')).resolves.toEqual(ada)

    const [url, init] = fetch.mock.calls[0]!
    expect(url).toBe('http://api.test/api/v1/members/m-1')
    expect(new Headers(init?.headers).get('Accept')).toBe(JSON_API)
  })

  it('encodes the id in the path', async () => {
    const { api, fetch } = clientReturning(
      jsonApiResponse(200, { data: adaResource, included: [adaWallet, adaAccount] }),
    )

    await api.getMember('a/b')

    expect(fetch.mock.calls[0]![0]).toBe('http://api.test/api/v1/members/a%2Fb')
  })

  it('turns an error document into an ApiError with its status and errors', async () => {
    const { api } = clientReturning(
      jsonApiResponse(404, {
        errors: [{ status: '404', code: 'not_found', title: 'Not Found' }],
      }),
    )

    const error = await api.getMember('42').catch((e: unknown) => e)

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({
      status: 404,
      errors: [{ status: 404, code: 'not_found', title: 'Not Found' }],
    })
  })

  it('turns a failed request into a NetworkError', async () => {
    const { api } = clientReturning(new TypeError('Failed to fetch'))

    await expect(api.getMember('m-1')).rejects.toBeInstanceOf(NetworkError)
  })

  it('rejects a document that is not a member with a ResponseFormatError', async () => {
    const { api } = clientReturning(jsonApiResponse(200, { data: { type: 'members', id: 'm-1' } }))

    await expect(api.getMember('m-1')).rejects.toBeInstanceOf(ResponseFormatError)
  })

  it('rejects an error status without an error document with a ResponseFormatError', async () => {
    const { api } = clientReturning(new Response('<html>Bad Gateway</html>', { status: 502 }))

    await expect(api.getMember('m-1')).rejects.toMatchObject({
      name: 'ResponseFormatError',
      status: 502,
    })
  })
})

describe('listMembers', () => {
  it('requests a page and parses the members, pagination, and total', async () => {
    const { api, fetch } = clientReturning(
      jsonApiResponse(200, {
        data: [adaResource],
        included: [adaWallet, adaAccount],
        links: {
          first: '/api/v1/members?page[number]=1&page[size]=2',
          prev: '/api/v1/members?page[number]=1&page[size]=2',
          next: null,
          last: '/api/v1/members?page[number]=2&page[size]=2',
        },
        meta: { total: 3 },
      }),
    )

    await expect(api.listMembers({ number: 2, size: 2 })).resolves.toEqual({
      items: [ada],
      total: 3,
      pages: {
        first: { number: 1, size: 2 },
        prev: { number: 1, size: 2 },
        next: null,
        last: { number: 2, size: 2 },
      },
    })
    expect(fetch.mock.calls[0]![0]).toBe('http://api.test/api/v1/members?page%5Bnumber%5D=2&page%5Bsize%5D=2')
  })

  it('uses the API default page when none is given', async () => {
    const { api, fetch } = clientReturning(
      jsonApiResponse(200, {
        data: [],
        links: {
          first: '/api/v1/members?page[number]=1&page[size]=20',
          prev: null,
          next: null,
          last: '/api/v1/members?page[number]=1&page[size]=20',
        },
        meta: { total: 0 },
      }),
    )

    await expect(api.listMembers()).resolves.toMatchObject({
      items: [],
      total: 0,
    })
    expect(fetch.mock.calls[0]![0]).toBe('http://api.test/api/v1/members')
  })
})

describe('listMembers against the deployed API', () => {
  it('parses a wallet without accounts, as the API sends it before any movement', async () => {
    // Copied from GET /api/v1/members?page[size]=1 of the deployed API.
    const { api } = clientReturning(
      jsonApiResponse(200, {
        data: [
          {
            attributes: { name: 'Demo Member', email: 'demo@example.com' },
            id: '80234634-b7f2-4fb8-91b9-e19d5818636d',
            links: { self: '/api/v1/members/80234634-b7f2-4fb8-91b9-e19d5818636d' },
            type: 'members',
            relationships: {
              wallets: {
                data: [{ id: 'c7a5a32c-f5ec-4125-a19b-0a7a1ff29bd5', type: 'wallets' }],
                links: { related: '/api/v1/members/80234634-b7f2-4fb8-91b9-e19d5818636d/wallets' },
              },
            },
          },
        ],
        links: {
          first: '/api/v1/members?page[number]=1&page[size]=1',
          last: '/api/v1/members?page[number]=123&page[size]=1',
          next: '/api/v1/members?page[number]=2&page[size]=1',
          prev: null,
        },
        meta: { total: 123 },
        included: [
          {
            id: 'c7a5a32c-f5ec-4125-a19b-0a7a1ff29bd5',
            links: { self: '/api/v1/wallets/c7a5a32c-f5ec-4125-a19b-0a7a1ff29bd5' },
            type: 'wallets',
            relationships: {
              member: { data: { id: '80234634-b7f2-4fb8-91b9-e19d5818636d', type: 'members' } },
              accounts: { data: [] },
            },
          },
        ],
      }),
    )

    const members = await api.listMembers({ number: 1, size: 1 })

    expect(members.items[0]!.wallets).toEqual([
      {
        id: 'c7a5a32c-f5ec-4125-a19b-0a7a1ff29bd5',
        memberId: '80234634-b7f2-4fb8-91b9-e19d5818636d',
        accounts: [],
      },
    ])
  })
})

describe('listMembers with an invalid pagination link', () => {
  it('rejects a link without a valid page with a ResponseFormatError', async () => {
    const { api } = clientReturning(
      jsonApiResponse(200, {
        data: [],
        links: { first: '/api/v1/members', prev: null, next: null, last: '/api/v1/members' },
        meta: { total: 0 },
      }),
    )

    await expect(api.listMembers()).rejects.toMatchObject({
      name: 'ResponseFormatError',
      message: expect.stringContaining('links.first has no valid page'),
    })
  })
})

describe('listMemberWallets', () => {
  it('requests the wallets of a member and parses them', async () => {
    const { api, fetch } = clientReturning(
      jsonApiResponse(200, {
        data: [adaWallet],
        included: [adaAccount],
        links: {
          first: '/api/v1/members/m-1/wallets?page[number]=1&page[size]=20',
          prev: null,
          next: null,
          last: '/api/v1/members/m-1/wallets?page[number]=1&page[size]=20',
        },
        meta: { total: 1 },
      }),
    )

    await expect(api.listMemberWallets('m-1')).resolves.toMatchObject({
      items: [{ id: 'w-1', memberId: 'm-1', accounts: [{ currency: 'ACME', balance: 120 }] }],
      total: 1,
    })
    expect(fetch.mock.calls[0]![0]).toBe('http://api.test/api/v1/members/m-1/wallets')
  })
})

describe('enrolMember', () => {
  it('posts a JSON:API document and parses the created member', async () => {
    const { api, fetch } = clientReturning(
      jsonApiResponse(201, { data: adaResource, included: [adaWallet, adaAccount] }),
    )

    await expect(
      api.enrolMember({ customerReference: 'C-1', name: 'Ada Lovelace', email: 'ada@example.com' }),
    ).resolves.toEqual(ada)

    const [url, init] = fetch.mock.calls[0]!
    expect(url).toBe('http://api.test/api/v1/members')
    expect(init?.method).toBe('POST')
    expect(new Headers(init?.headers).get('Content-Type')).toBe(JSON_API)
    expect(JSON.parse(init?.body as string)).toEqual({
      data: {
        type: 'members',
        attributes: { customerReference: 'C-1', name: 'Ada Lovelace', email: 'ada@example.com' },
      },
    })
  })

  it('keeps the source pointer of validation errors', async () => {
    const { api } = clientReturning(
      jsonApiResponse(422, {
        errors: [
          {
            status: '422',
            code: 'taken',
            title: 'Unprocessable Content',
            detail: 'has already been taken',
            source: { pointer: '/data/attributes/email' },
          },
        ],
      }),
    )

    await expect(
      api.enrolMember({ customerReference: 'C-1', name: 'Ada', email: 'ada@example.com' }),
    ).rejects.toMatchObject({
      status: 422,
      errors: [
        {
          code: 'taken',
          detail: 'has already been taken',
          pointer: '/data/attributes/email',
        },
      ],
    })
  })
})

describe('getHealth', () => {
  it('returns the status of an available API', async () => {
    const { api, fetch } = clientReturning(jsonApiResponse(200, { meta: { status: 'ok' } }))

    await expect(api.getHealth()).resolves.toEqual({ status: 'ok' })
    expect(fetch.mock.calls[0]![0]).toBe('http://api.test/api/health')
  })

  it('turns a 503 into an ApiError', async () => {
    const { api } = clientReturning(
      jsonApiResponse(503, {
        errors: [
          {
            status: '503',
            code: 'service_unavailable',
            title: 'Service Unavailable',
          },
        ],
      }),
    )

    await expect(api.getHealth()).rejects.toMatchObject({
      name: 'ApiError',
      status: 503,
    })
  })
})

describe('getSettings', () => {
  it("reads the API's limits that the client follows, ignoring the others", async () => {
    const { api, fetch } = clientReturning(
      jsonApiResponse(200, {
        data: {
          type: 'settings',
          id: 'current',
          attributes: {
            webhooks: { maxAttempts: 8 },
            imports: { maxBytes: 2_000_000, maxLines: 500, maxLineBytes: 10_000 },
            pagination: { defaultSize: 20, maxSize: 50 },
            movements: { maxAmount: 1_000_000_000 },
            apiKeys: { maxAllowedIps: 20 },
          },
          links: { self: '/api/v1/settings' },
        },
      }),
    )

    await expect(api.getSettings()).resolves.toEqual({
      imports: { maxBytes: 2_000_000, maxLines: 500 },
      pagination: { maxSize: 50 },
    })
    expect(fetch.mock.calls[0]![0]).toBe('http://api.test/api/v1/settings')
  })

  it('rejects a document without the limits', async () => {
    const { api } = clientReturning(
      jsonApiResponse(200, { data: { type: 'settings', id: 'current', attributes: { imports: {} } } }),
    )

    await expect(api.getSettings()).rejects.toMatchObject({ name: 'ResponseFormatError' })
  })
})

const earnResource = {
  type: 'transactions',
  id: 't-1',
  attributes: {
    kind: 'earn',
    externalReference: 'order-42',
    reason: null,
    insertedAt: '2026-12-04T10:00:00Z',
    entries: [
      { account: 'a-pool', amount: -100, currency: 'DEMO' },
      { account: 'a-1', amount: 100, currency: 'DEMO' },
    ],
  },
  relationships: {
    accounts: { data: [{ type: 'accounts', id: 'a-1' }] },
    reverses: { data: null },
  },
  links: { self: '/api/v1/transactions/t-1' },
}

const earnedAccount = { ...adaAccount, attributes: { currency: 'DEMO', balance: 100 } }

const earned = {
  id: 't-1',
  kind: 'earn',
  externalReference: 'order-42',
  reason: null,
  insertedAt: '2026-12-04T10:00:00Z',
  entries: [
    { account: 'a-pool', amount: -100, currency: 'DEMO' },
    { account: 'a-1', amount: 100, currency: 'DEMO' },
  ],
  accounts: [{ currency: 'DEMO', balance: 100 }],
  points: [{ amount: 100, currency: 'DEMO' }],
  reverses: null,
}

describe.each([
  ['earnPoints', 'earn'],
  ['redeemPoints', 'redeem'],
] as const)('%s', (action, route) => {
  it(`posts a movement to /${route} with the intent's Idempotency-Key and parses the transaction`, async () => {
    const { api, fetch } = clientReturning(
      jsonApiResponse(201, { data: earnResource, included: [earnedAccount] }),
    )

    await expect(
      api[action]('w/1', { currency: 'DEMO', amount: 100, externalReference: 'order-42' }, 'key-1'),
    ).resolves.toEqual(earned)

    const [url, init] = fetch.mock.calls[0]!
    expect(url).toBe(`http://api.test/api/v1/wallets/w%2F1/${route}`)
    expect(init?.method).toBe('POST')
    expect(new Headers(init?.headers).get('Idempotency-Key')).toBe('key-1')
    expect(JSON.parse(init?.body as string)).toEqual({
      data: {
        type: 'transactions',
        attributes: { currency: 'DEMO', amount: 100, externalReference: 'order-42' },
      },
    })
  })
})

describe('requests without a movement', () => {
  it('send no Idempotency-Key', async () => {
    const { api, fetch } = clientReturning(
      jsonApiResponse(201, { data: adaResource, included: [adaWallet, adaAccount] }),
    )

    await api.enrolMember({ customerReference: 'C-1', name: 'Ada Lovelace', email: 'ada@example.com' })

    expect(new Headers(fetch.mock.calls[0]![1]?.headers).has('Idempotency-Key')).toBe(false)
  })
})

const reversalResource = {
  ...earnResource,
  id: 't-2',
  attributes: {
    ...earnResource.attributes,
    kind: 'reversal',
    reason: 'refund',
    externalReference: null,
    entries: [
      { account: 'a-pool', amount: 100, currency: 'DEMO' },
      { account: 'a-1', amount: -100, currency: 'DEMO' },
    ],
  },
  relationships: {
    accounts: { data: [{ type: 'accounts', id: 'a-1' }] },
    reverses: { data: { type: 'transactions', id: 't-1' } },
  },
  links: { self: '/api/v1/transactions/t-2' },
}

describe('listWalletTransactions', () => {
  it("requests a page of the wallet's transactions and parses each with its member points", async () => {
    const reversedAccount = { ...adaAccount, attributes: { currency: 'DEMO', balance: 0 } }
    const { api, fetch } = clientReturning(
      jsonApiResponse(200, {
        data: [reversalResource, earnResource],
        included: [reversedAccount],
        links: {
          first: '/api/v1/wallets/w-1/transactions?page[number]=1&page[size]=2',
          prev: null,
          next: '/api/v1/wallets/w-1/transactions?page[number]=2&page[size]=2',
          last: '/api/v1/wallets/w-1/transactions?page[number]=2&page[size]=2',
        },
        meta: { total: 3 },
      }),
    )

    const page = await api.listWalletTransactions('w/1', { number: 1, size: 2 })

    expect(fetch.mock.calls[0]![0]).toBe(
      'http://api.test/api/v1/wallets/w%2F1/transactions?page%5Bnumber%5D=1&page%5Bsize%5D=2',
    )
    expect(page.total).toBe(3)
    expect(page.pages.next).toEqual({ number: 2, size: 2 })
    expect(
      page.items.map(({ id, kind, reason, reverses, points }) => ({ id, kind, reason, reverses, points })),
    ).toEqual([
      {
        id: 't-2',
        kind: 'reversal',
        reason: 'refund',
        reverses: 't-1',
        points: [{ amount: -100, currency: 'DEMO' }],
      },
      { id: 't-1', kind: 'earn', reason: null, reverses: null, points: [{ amount: 100, currency: 'DEMO' }] },
    ])
  })
})

describe('reverseTransaction', () => {
  it("posts the reason with the intent's Idempotency-Key and parses the reversal", async () => {
    const { api, fetch } = clientReturning(
      jsonApiResponse(201, { data: reversalResource, included: [adaAccount] }),
    )

    const reversal = await api.reverseTransaction(
      't/1',
      { reason: 'refund', externalReference: 'rma-7' },
      'key-2',
    )

    expect(reversal).toMatchObject({ id: 't-2', kind: 'reversal', reverses: 't-1' })
    const [url, init] = fetch.mock.calls[0]!
    expect(url).toBe('http://api.test/api/v1/transactions/t%2F1/reversal')
    expect(init?.method).toBe('POST')
    expect(new Headers(init?.headers).get('Idempotency-Key')).toBe('key-2')
    expect(JSON.parse(init?.body as string)).toEqual({
      data: { type: 'transactions', attributes: { reason: 'refund', externalReference: 'rma-7' } },
    })
  })
})

const userDocument = (meta?: object) => ({
  data: {
    type: 'users',
    id: 'u-1',
    attributes: { email: 'ada@example.com', roles: ['operator'] },
    links: { self: '/api/v1/me' },
  },
  ...(meta && { meta }),
})

describe('sign-in', () => {
  it('sends credentials with every request, so the session cookie goes along', async () => {
    const { api, fetch } = clientReturning(jsonApiResponse(200, { meta: { status: 'ok' } }))

    await api.getHealth()

    expect(fetch.mock.calls[0]![1]).toMatchObject({ credentials: 'include' })
  })

  it('requests a sign-in link for an email', async () => {
    const { api, fetch } = clientReturning(jsonApiResponse(202, { meta: { message: 'sent' } }))

    await expect(api.requestSignInLink('ada@example.com')).resolves.toBeUndefined()

    const [url, init] = fetch.mock.calls[0]!
    expect(url).toBe('http://api.test/api/v1/sign-in-links')
    expect(init?.method).toBe('POST')
    expect(JSON.parse(String(init?.body))).toEqual({
      data: { type: 'signInLinks', attributes: { email: 'ada@example.com' } },
    })
  })

  it('signs in with the token of a link and returns the user and the CSRF token', async () => {
    const { api, fetch } = clientReturning(jsonApiResponse(201, userDocument({ csrfToken: 'csrf-1' })))

    await expect(api.signIn('link-token')).resolves.toEqual({
      user: { id: 'u-1', email: 'ada@example.com', roles: ['operator'] },
      csrfToken: 'csrf-1',
    })

    const [url, init] = fetch.mock.calls[0]!
    expect(url).toBe('http://api.test/api/v1/sessions')
    expect(JSON.parse(String(init?.body))).toEqual({
      data: { type: 'sessions', attributes: { token: 'link-token' } },
    })
  })

  it('fetches the current user, without a CSRF token when the API sends none', async () => {
    const { api, fetch } = clientReturning(jsonApiResponse(200, userDocument()))

    await expect(api.getCurrentUser()).resolves.toEqual({
      user: { id: 'u-1', email: 'ada@example.com', roles: ['operator'] },
      csrfToken: null,
    })
    expect(fetch.mock.calls[0]![0]).toBe('http://api.test/api/v1/me')
  })

  it('rejects the current user with an ApiError 401 when signed out', async () => {
    const { api } = clientReturning(
      jsonApiResponse(401, { errors: [{ status: '401', code: 'unauthenticated', title: 'Unauthorized' }] }),
    )

    const error = await api.getCurrentUser().catch((e: unknown) => e)

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 401 })
  })

  it("sends the session's CSRF token with every write, and stops after signing out", async () => {
    const responses = [
      jsonApiResponse(200, userDocument({ csrfToken: 'csrf-1' })),
      jsonApiResponse(201, { data: adaResource, included: [adaWallet, adaAccount] }),
      new Response(null, { status: 204 }),
      jsonApiResponse(201, { data: adaResource, included: [adaWallet, adaAccount] }),
    ]
    const fetch = vi.fn<typeof globalThis.fetch>(() => Promise.resolve(responses.shift()!))
    const api = createApiClient({ baseUrl: 'http://api.test', fetch })
    const csrfOf = (call: number) => new Headers(fetch.mock.calls[call]![1]?.headers).get('X-CSRF-Token')

    await api.getCurrentUser()
    await api.enrolMember({ customerReference: 'C-1', name: 'Ada Lovelace', email: 'ada@example.com' })
    await api.signOut('csrf-1')
    await api.enrolMember({ customerReference: 'C-1', name: 'Ada Lovelace', email: 'ada@example.com' })

    expect(csrfOf(0)).toBeNull()
    expect(csrfOf(1)).toBe('csrf-1')
    expect(csrfOf(3)).toBeNull()
  })

  it("names the chosen partner in every request of a partner's client, which shares the session", async () => {
    const responses = [
      jsonApiResponse(200, userDocument({ csrfToken: 'csrf-1' })),
      jsonApiResponse(201, { data: adaResource, included: [adaWallet, adaAccount] }),
      jsonApiResponse(201, { data: adaResource, included: [adaWallet, adaAccount] }),
    ]
    const fetch = vi.fn<typeof globalThis.fetch>(() => Promise.resolve(responses.shift()!))
    const api = createApiClient({ baseUrl: 'http://api.test', fetch })
    const headerOf = (call: number, name: string) =>
      new Headers(fetch.mock.calls[call]![1]?.headers).get(name)
    const enrolment = { customerReference: 'C-1', name: 'Ada Lovelace', email: 'ada@example.com' }

    await api.getCurrentUser()
    await api.forPartner('p-1').enrolMember(enrolment)
    await api.enrolMember(enrolment)

    expect(headerOf(1, 'X-Partner-Id')).toBe('p-1')
    expect(headerOf(1, 'X-CSRF-Token')).toBe('csrf-1')
    expect(headerOf(2, 'X-Partner-Id')).toBeNull()
  })

  it('signs out with the CSRF token, accepting the empty 204 answer', async () => {
    const { api, fetch } = clientReturning(new Response(null, { status: 204 }))

    await expect(api.signOut('csrf-1')).resolves.toBeUndefined()

    const [url, init] = fetch.mock.calls[0]!
    expect(url).toBe('http://api.test/api/v1/sessions/current')
    expect(init?.method).toBe('DELETE')
    expect(new Headers(init?.headers).get('X-CSRF-Token')).toBe('csrf-1')
  })
})

describe('listPrograms', () => {
  it("requests the partner's programs in the page given, and parses them", async () => {
    const { api, fetch } = clientReturning(
      jsonApiResponse(200, {
        data: [{ type: 'programs', id: 'p-1', attributes: { name: 'Acme Points', currency: 'ACME' } }],
        links: {
          first: '/api/v1/programs?page[number]=1&page[size]=100',
          prev: null,
          next: null,
          last: '/api/v1/programs?page[number]=1&page[size]=100',
        },
        meta: { total: 1 },
      }),
    )

    await expect(api.listPrograms({ number: 1, size: 100 })).resolves.toMatchObject({
      items: [{ id: 'p-1', name: 'Acme Points', currency: 'ACME' }],
      total: 1,
    })
    expect(fetch.mock.calls[0]![0]).toBe(
      'http://api.test/api/v1/programs?page%5Bnumber%5D=1&page%5Bsize%5D=100',
    )
  })
})

const keyResource = {
  type: 'apiKeys',
  id: 'k-1',
  attributes: {
    name: 'Shop',
    prefix: 'le_live_abc',
    insertedAt: '2026-12-05T10:00:00Z',
    lastUsedAt: null,
    revokedAt: null,
    allowedIps: ['203.0.113.0/24'],
  },
}

describe('API keys', () => {
  it("lists the partner's keys", async () => {
    const { api, fetch } = clientReturning(jsonApiResponse(200, { data: [keyResource] }))

    await expect(api.listApiKeys()).resolves.toEqual([
      {
        id: 'k-1',
        name: 'Shop',
        prefix: 'le_live_abc',
        insertedAt: '2026-12-05T10:00:00Z',
        lastUsedAt: null,
        revokedAt: null,
        allowedIps: ['203.0.113.0/24'],
      },
    ])
    expect(fetch.mock.calls[0]![0]).toBe('http://api.test/api/v1/api-keys')
  })

  it('creates a key and reads its secret', async () => {
    const { api, fetch } = clientReturning(
      jsonApiResponse(201, {
        data: { ...keyResource, attributes: { ...keyResource.attributes, key: 'le_live_abc_s3cr3t' } },
      }),
    )

    await expect(api.createApiKey('Shop')).resolves.toMatchObject({ id: 'k-1', key: 'le_live_abc_s3cr3t' })
    const [url, init] = fetch.mock.calls[0]!
    expect(url).toBe('http://api.test/api/v1/api-keys')
    expect(init?.method).toBe('POST')
    expect(JSON.parse(init?.body as string)).toEqual({
      data: { type: 'apiKeys', attributes: { name: 'Shop' } },
    })
  })

  it('creates a key limited to address ranges', async () => {
    const { api, fetch } = clientReturning(
      jsonApiResponse(201, {
        data: { ...keyResource, attributes: { ...keyResource.attributes, key: 'le_live_abc_s3cr3t' } },
      }),
    )

    await expect(api.createApiKey('Shop', ['203.0.113.0/24'])).resolves.toMatchObject({
      allowedIps: ['203.0.113.0/24'],
    })
    expect(JSON.parse(fetch.mock.calls[0]![1]?.body as string)).toEqual({
      data: { type: 'apiKeys', attributes: { name: 'Shop', allowedIps: ['203.0.113.0/24'] } },
    })
  })

  it("replaces a key's address ranges", async () => {
    const { api, fetch } = clientReturning(
      jsonApiResponse(200, {
        data: { ...keyResource, attributes: { ...keyResource.attributes, allowedIps: [] } },
      }),
    )

    await expect(api.setApiKeyAllowedIps('k-1', [])).resolves.toMatchObject({ allowedIps: [] })
    const [url, init] = fetch.mock.calls[0]!
    expect(url).toBe('http://api.test/api/v1/api-keys/k-1')
    expect(init?.method).toBe('PATCH')
    expect(JSON.parse(init?.body as string)).toEqual({
      data: { type: 'apiKeys', id: 'k-1', attributes: { allowedIps: [] } },
    })
  })

  it('deletes a revoked key for good, archiving it, and reads nothing back', async () => {
    const { api, fetch } = clientReturning(new Response(null, { status: 204 }))

    await expect(api.archiveApiKey('k-1')).resolves.toBeUndefined()
    const [url, init] = fetch.mock.calls[0]!
    expect(url).toBe('http://api.test/api/v1/api-keys/k-1/archival')
    expect(init?.method).toBe('POST')
  })

  it('revokes a key and reads when', async () => {
    const { api, fetch } = clientReturning(
      jsonApiResponse(200, {
        data: {
          ...keyResource,
          attributes: { ...keyResource.attributes, revokedAt: '2026-12-05T12:00:00Z' },
        },
      }),
    )

    await expect(api.revokeApiKey('k-1')).resolves.toMatchObject({ revokedAt: '2026-12-05T12:00:00Z' })
    const [url, init] = fetch.mock.calls[0]!
    expect(url).toBe('http://api.test/api/v1/api-keys/k-1')
    expect(init?.method).toBe('DELETE')
  })
})

describe('listTransactions', () => {
  it("requests a page of the partner's transactions and parses each with its member's customer reference and name", async () => {
    const { api, fetch } = clientReturning(
      jsonApiResponse(200, {
        data: [earnResource],
        included: [
          earnedAccount,
          adaWallet,
          { ...adaResource, attributes: { ...adaResource.attributes, customerReference: 'A-1' } },
        ],
        links: {
          first: '/api/v1/transactions?page[number]=1&page[size]=1',
          prev: '/api/v1/transactions?page[number]=1&page[size]=1',
          next: null,
          last: '/api/v1/transactions?page[number]=2&page[size]=1',
        },
        meta: { total: 2 },
      }),
    )

    await expect(api.listTransactions({ number: 2, size: 1 })).resolves.toEqual({
      items: [{ ...earned, member: { id: 'm-1', customerReference: 'A-1', name: 'Ada Lovelace' } }],
      total: 2,
      pages: {
        first: { number: 1, size: 1 },
        prev: { number: 1, size: 1 },
        next: null,
        last: { number: 2, size: 1 },
      },
    })
    expect(fetch.mock.calls[0]![0]).toBe(
      'http://api.test/api/v1/transactions?page%5Bnumber%5D=2&page%5Bsize%5D=1',
    )
  })
})

describe('getActivity', () => {
  it("parses the partner's number of members and totals per program", async () => {
    const { api, fetch } = clientReturning(
      jsonApiResponse(200, {
        data: {
          type: 'activities',
          id: 'p-1',
          attributes: {
            memberCount: 2,
            programs: [{ name: 'Demo Points', currency: 'DEMO', earned: 100, redeemed: 30, outstanding: 70 }],
          },
          relationships: { latestTransactions: { data: [{ type: 'transactions', id: 't-1' }] } },
          links: { self: '/api/v1/activity' },
        },
        included: [earnResource, earnedAccount, adaWallet],
      }),
    )

    await expect(api.getActivity()).resolves.toEqual({
      memberCount: 2,
      programs: [{ name: 'Demo Points', currency: 'DEMO', earned: 100, redeemed: 30, outstanding: 70 }],
    })
    expect(fetch.mock.calls[0]![0]).toBe('http://api.test/api/v1/activity')
  })
})

const acmePartner = {
  type: 'partners',
  id: 'p-1',
  attributes: { name: 'Acme', memberCount: 3 },
  relationships: { programs: { data: [{ type: 'programs', id: 'pr-1' }] } },
  links: { self: '/api/v1/operator/partners/p-1' },
}

const acmeProgram = { type: 'programs', id: 'pr-1', attributes: { name: 'Acme Points', currency: 'ACME' } }

const operatorAda = {
  type: 'members',
  id: 'm-1',
  attributes: {
    email: 'ada@example.com',
    enrolments: [{ partnerId: 'p-1', partnerName: 'Acme', customerReference: 'C-1', name: 'Ada' }],
  },
  relationships: { wallets: { data: [{ type: 'wallets', id: 'w-1' }] } },
  links: { self: '/api/v1/operator/members/m-1' },
}

const onePage = (path: string) => ({
  first: `${path}?page[number]=1&page[size]=20`,
  prev: null,
  next: null,
  last: `${path}?page[number]=1&page[size]=20`,
})

describe('operator views', () => {
  it('lists every partner with its programs and number of members', async () => {
    const { api, fetch } = clientReturning(
      jsonApiResponse(200, {
        data: [acmePartner],
        included: [acmeProgram],
        links: onePage('/api/v1/operator/partners'),
        meta: { total: 1 },
      }),
    )

    const page = await api.listAllPartners({ number: 1, size: 20 })

    expect(fetch.mock.calls[0]![0]).toBe(
      'http://api.test/api/v1/operator/partners?page%5Bnumber%5D=1&page%5Bsize%5D=20',
    )
    expect(page.items).toEqual([
      {
        id: 'p-1',
        name: 'Acme',
        memberCount: 3,
        programs: [{ id: 'pr-1', name: 'Acme Points', currency: 'ACME' }],
      },
    ])
  })

  it('onboards a partner, leaving out the optional attributes that are empty', async () => {
    const { api, fetch } = clientReturning(
      jsonApiResponse(201, { data: acmePartner, included: [acmeProgram] }),
    )

    await expect(
      api.onboardPartner({ name: 'Acme', programName: '', currency: 'ACME', userEmail: 'grace@acme.com' }),
    ).resolves.toMatchObject({ id: 'p-1', programs: [{ currency: 'ACME' }] })

    const [url, init] = fetch.mock.calls[0]!
    expect(url).toBe('http://api.test/api/v1/operator/partners')
    expect(init?.method).toBe('POST')
    expect(JSON.parse(init?.body as string)).toEqual({
      data: { type: 'partners', attributes: { name: 'Acme', currency: 'ACME', userEmail: 'grace@acme.com' } },
    })
  })

  it('fetches any partner by id', async () => {
    const { api, fetch } = clientReturning(
      jsonApiResponse(200, { data: acmePartner, included: [acmeProgram] }),
    )

    await expect(api.getAnyPartner('p/1')).resolves.toMatchObject({ name: 'Acme', memberCount: 3 })
    expect(fetch.mock.calls[0]![0]).toBe('http://api.test/api/v1/operator/partners/p%2F1')
  })

  it('lists every member with their enrolments and balances in every program', async () => {
    const { api, fetch } = clientReturning(
      jsonApiResponse(200, {
        data: [operatorAda],
        included: [adaWallet, adaAccount],
        links: onePage('/api/v1/operator/members'),
        meta: { total: 1 },
      }),
    )

    const page = await api.listAllMembers()

    expect(fetch.mock.calls[0]![0]).toBe('http://api.test/api/v1/operator/members')
    expect(page.items).toEqual([
      {
        id: 'm-1',
        email: 'ada@example.com',
        enrolments: [{ partnerId: 'p-1', partnerName: 'Acme', customerReference: 'C-1', name: 'Ada' }],
        wallets: ada.wallets,
      },
    ])
  })

  it('filters members by a part of their email and by a partner, a page at a time', async () => {
    const { api, fetch } = clientReturning(
      jsonApiResponse(200, {
        data: [operatorAda],
        included: [adaWallet, adaAccount],
        links: onePage('/api/v1/operator/members'),
        meta: { total: 1 },
      }),
    )

    await api.listAllMembers({ number: 2, size: 10 }, { email: 'ada+1@', partnerId: 'p-1' })

    expect(fetch.mock.calls[0]![0]).toBe(
      'http://api.test/api/v1/operator/members?page%5Bnumber%5D=2&page%5Bsize%5D=10&filter%5Bemail%5D=ada%2B1%40&filter%5Bpartner%5D=p-1',
    )
  })

  it('fetches any member by id', async () => {
    const { api, fetch } = clientReturning(
      jsonApiResponse(200, { data: operatorAda, included: [adaWallet, adaAccount] }),
    )

    await expect(api.getAnyMember('m-1')).resolves.toMatchObject({ email: 'ada@example.com' })
    expect(fetch.mock.calls[0]![0]).toBe('http://api.test/api/v1/operator/members/m-1')
  })

  it('turns an unknown partner into an ApiError 404', async () => {
    const { api } = clientReturning(
      jsonApiResponse(404, { errors: [{ status: '404', code: 'not_found', title: 'Not Found' }] }),
    )

    await expect(api.getAnyPartner('p-9')).rejects.toMatchObject({ name: 'ApiError', status: 404 })
  })

  it('rejects a partner whose program is not included with a ResponseFormatError', async () => {
    const { api } = clientReturning(jsonApiResponse(200, { data: acmePartner, included: [] }))

    await expect(api.getAnyPartner('p-1')).rejects.toBeInstanceOf(ResponseFormatError)
  })
})

describe('getPlatformSummary', () => {
  it("parses the platform's counts and each program's totals with its partner", async () => {
    const { api, fetch } = clientReturning(
      jsonApiResponse(200, {
        data: {
          type: 'platformSummaries',
          id: 'platform',
          attributes: {
            partnerCount: 2,
            memberCount: 5,
            programs: [
              {
                partnerId: 'p-1',
                partnerName: 'Acme',
                name: 'Acme Points',
                currency: 'ACME',
                earned: 100,
                redeemed: 30,
                outstanding: 70,
              },
            ],
          },
          links: { self: '/api/v1/operator/summary' },
        },
      }),
    )

    await expect(api.getPlatformSummary()).resolves.toEqual({
      partnerCount: 2,
      memberCount: 5,
      programs: [
        {
          partnerId: 'p-1',
          partnerName: 'Acme',
          name: 'Acme Points',
          currency: 'ACME',
          earned: 100,
          redeemed: 30,
          outstanding: 70,
        },
      ],
    })
    expect(fetch.mock.calls[0]![0]).toBe('http://api.test/api/v1/operator/summary')
  })

  it('rejects a document of another type with a ResponseFormatError', async () => {
    const { api } = clientReturning(
      jsonApiResponse(200, { data: { type: 'activities', id: 'platform', attributes: {} } }),
    )

    await expect(api.getPlatformSummary()).rejects.toBeInstanceOf(ResponseFormatError)
  })
})

describe('getReconciliation', () => {
  it('parses whether the ledger reconciles and each discrepancy with its subject', async () => {
    const { api, fetch } = clientReturning(
      jsonApiResponse(200, {
        data: {
          type: 'reconciliations',
          id: 'ledger',
          attributes: {
            reconciled: false,
            discrepancies: [
              {
                kind: 'balance_mismatch',
                subject: { type: 'accounts', id: 'a-1' },
                currency: 'ACME',
                expected: 70,
                actual: 75,
              },
              {
                kind: 'unbalanced_transaction',
                subject: { type: 'transactions', id: 't-1' },
                currency: null,
                expected: 0,
                actual: 5,
              },
            ],
          },
          links: { self: '/api/v1/operator/reconciliation' },
        },
      }),
    )

    await expect(api.getReconciliation()).resolves.toEqual({
      reconciled: false,
      discrepancies: [
        {
          kind: 'balance_mismatch',
          subject: { type: 'accounts', id: 'a-1' },
          currency: 'ACME',
          expected: 70,
          actual: 75,
        },
        {
          kind: 'unbalanced_transaction',
          subject: { type: 'transactions', id: 't-1' },
          currency: null,
          expected: 0,
          actual: 5,
        },
      ],
    })
    expect(fetch.mock.calls[0]![0]).toBe('http://api.test/api/v1/operator/reconciliation')
  })

  it('rejects an unknown kind of discrepancy with a ResponseFormatError', async () => {
    const { api } = clientReturning(
      jsonApiResponse(200, {
        data: {
          type: 'reconciliations',
          id: 'ledger',
          attributes: {
            reconciled: false,
            discrepancies: [
              {
                kind: 'other',
                subject: { type: 'accounts', id: null },
                currency: null,
                expected: 0,
                actual: 1,
              },
            ],
          },
        },
      }),
    )

    await expect(api.getReconciliation()).rejects.toBeInstanceOf(ResponseFormatError)
  })
})

describe('listAuditEntries', () => {
  const entry = {
    type: 'auditEntries',
    id: 'e-1',
    attributes: {
      action: 'points_earned',
      occurredAt: '2026-12-07T10:00:00.000000Z',
      actor: { type: 'apiKeys', id: 'k-1', label: 'POS' },
      partner: { id: 'p-1', name: 'Acme' },
      subject: { type: 'transactions', id: 't-1' },
      details: {
        member: { id: 'm-1', email: 'ada@example.com' },
        amount: 50,
        currency: 'ACME',
        program: 'Acme Points',
      },
    },
  }

  it('parses a sign-in with a demo link, by its operator', async () => {
    const { api } = clientReturning(
      jsonApiResponse(200, {
        data: [
          {
            ...entry,
            attributes: {
              ...entry.attributes,
              action: 'signed_in_with_demo_link',
              partner: null,
              subject: { type: 'users', id: 'x-1' },
              details: { email: 'demo@example.com' },
            },
          },
        ],
        links: { first: null, prev: null, next: null, last: null },
        meta: { total: 1 },
      }),
    )

    const page = await api.listAuditEntries({ number: 1, size: 20 }, undefined)

    expect(page.items[0]).toMatchObject({
      action: 'signed_in_with_demo_link',
      details: { email: 'demo@example.com' },
    })
  })

  it("parses the webhooks' actions, with their subjects and details", async () => {
    const webhookEntry = (id: string, action: string, type: string, details: object) => ({
      ...entry,
      id,
      attributes: { ...entry.attributes, action, subject: { type, id: `s-${id}` }, details },
    })
    const { api } = clientReturning(
      jsonApiResponse(200, {
        data: [
          webhookEntry('e-1', 'webhook_endpoint_set', 'webhookEndpoints', {
            url: 'https://acme.test/hooks',
            enabled: false,
          }),
          webhookEntry('e-2', 'webhook_secret_rotated', 'webhookEndpoints', {
            url: 'https://acme.test/hooks',
          }),
          webhookEntry('e-3', 'webhook_event_redelivered', 'webhookEvents', { eventId: 'evt_1' }),
        ],
        links: { first: null, prev: null, next: null, last: null },
        meta: { total: 3 },
      }),
    )

    const page = await api.listAuditEntries({ number: 1, size: 20 }, undefined)

    expect(page.items.map(({ action, subject, details }) => ({ action, subject, details }))).toEqual([
      {
        action: 'webhook_endpoint_set',
        subject: { type: 'webhookEndpoints', id: 's-e-1' },
        details: { url: 'https://acme.test/hooks', enabled: false },
      },
      {
        action: 'webhook_secret_rotated',
        subject: { type: 'webhookEndpoints', id: 's-e-2' },
        details: { url: 'https://acme.test/hooks' },
      },
      {
        action: 'webhook_event_redelivered',
        subject: { type: 'webhookEvents', id: 's-e-3' },
        details: { eventId: 'evt_1' },
      },
    ])
  })

  it("parses the change of an API key's addresses", async () => {
    const { api } = clientReturning(
      jsonApiResponse(200, {
        data: [
          {
            ...entry,
            attributes: {
              ...entry.attributes,
              action: 'api_key_allowed_ips_set',
              subject: { type: 'apiKeys', id: 'k-1' },
              details: { name: 'Shop', allowedIps: ['203.0.113.0/24'] },
            },
          },
        ],
        links: { first: null, prev: null, next: null, last: null },
        meta: { total: 1 },
      }),
    )

    const page = await api.listAuditEntries({ number: 1, size: 20 }, undefined)

    expect(page.items[0]).toMatchObject({
      action: 'api_key_allowed_ips_set',
      details: { name: 'Shop', allowedIps: ['203.0.113.0/24'] },
    })
  })

  it("parses an import's upload and its rows", async () => {
    const { api } = clientReturning(
      jsonApiResponse(200, {
        data: [
          {
            ...entry,
            attributes: {
              ...entry.attributes,
              action: 'import_created',
              subject: { type: 'imports', id: 'i-1' },
              details: { totalRows: 12 },
            },
          },
        ],
        links: { first: null, prev: null, next: null, last: null },
        meta: { total: 1 },
      }),
    )

    const page = await api.listAuditEntries({ number: 1, size: 20 }, undefined)

    expect(page.items[0]).toMatchObject({
      action: 'import_created',
      subject: { type: 'imports', id: 'i-1' },
      details: { totalRows: 12 },
    })
  })

  it('parses a page of entries, sending the page and the partner filter', async () => {
    const { api, fetch } = clientReturning(
      jsonApiResponse(200, {
        data: [entry, { ...entry, id: 'e-2', attributes: { ...entry.attributes, partner: null } }],
        links: { first: null, prev: null, next: null, last: null },
        meta: { total: 2 },
      }),
    )

    const page = await api.listAuditEntries({ number: 2, size: 10 }, 'p-1')

    expect(page.total).toBe(2)
    expect(page.items).toEqual([
      {
        id: 'e-1',
        action: 'points_earned',
        occurredAt: '2026-12-07T10:00:00.000000Z',
        actor: { type: 'apiKeys', id: 'k-1', label: 'POS' },
        partner: { id: 'p-1', name: 'Acme' },
        subject: { type: 'transactions', id: 't-1' },
        details: {
          member: { id: 'm-1', email: 'ada@example.com' },
          amount: 50,
          currency: 'ACME',
          program: 'Acme Points',
        },
      },
      {
        id: 'e-2',
        action: 'points_earned',
        occurredAt: '2026-12-07T10:00:00.000000Z',
        actor: { type: 'apiKeys', id: 'k-1', label: 'POS' },
        partner: null,
        subject: { type: 'transactions', id: 't-1' },
        details: {
          member: { id: 'm-1', email: 'ada@example.com' },
          amount: 50,
          currency: 'ACME',
          program: 'Acme Points',
        },
      },
    ])
    expect(fetch.mock.calls[0]![0]).toBe(
      'http://api.test/api/v1/operator/audit-entries?page%5Bnumber%5D=2&page%5Bsize%5D=10&filter%5Bpartner%5D=p-1',
    )
  })

  it('rejects an unknown action with a ResponseFormatError', async () => {
    const { api } = clientReturning(
      jsonApiResponse(200, {
        data: [{ ...entry, attributes: { ...entry.attributes, action: 'other' } }],
        links: { first: null, prev: null, next: null, last: null },
        meta: { total: 1 },
      }),
    )

    await expect(api.listAuditEntries()).rejects.toBeInstanceOf(ResponseFormatError)
  })

  it('reads an entry recorded before its details as having none', async () => {
    const { attributes } = entry
    const { details: _details, ...withoutDetails } = attributes
    const { api } = clientReturning(
      jsonApiResponse(200, {
        data: [{ ...entry, attributes: { ...withoutDetails, details: {} } }],
        links: { first: null, prev: null, next: null, last: null },
        meta: { total: 1 },
      }),
    )

    const page = await api.listAuditEntries()

    expect(page.items[0]!.details).toEqual({})
  })

  it("reads a colleague's invitation, with the invited user's email", async () => {
    const invitation = {
      ...entry,
      attributes: {
        ...entry.attributes,
        action: 'user_invited',
        actor: { type: 'users', id: 'u-1', label: 'ada@acme.com' },
        subject: { type: 'users', id: 'u-2' },
        details: { email: 'lin@acme.com' },
      },
    }
    const { api } = clientReturning(
      jsonApiResponse(200, {
        data: [invitation],
        links: { first: null, prev: null, next: null, last: null },
        meta: { total: 1 },
      }),
    )

    const page = await api.listAuditEntries()

    expect(page.items[0]).toMatchObject({
      action: 'user_invited',
      subject: { type: 'users', id: 'u-2' },
      details: { email: 'lin@acme.com' },
    })
  })
})

describe("the partner's users", () => {
  const lin = { type: 'users', id: 'u-2', attributes: { email: 'lin@acme.com', roles: ['partner_user'] } }

  it("lists the partner's users", async () => {
    const { api, fetch } = clientReturning(jsonApiResponse(200, { data: [lin] }))

    await expect(api.listPartnerUsers()).resolves.toEqual([
      { id: 'u-2', email: 'lin@acme.com', roles: ['partner_user'] },
    ])
    expect(fetch.mock.calls[0]![0]).toBe('http://api.test/api/v1/users')
  })

  it('invites a colleague by email', async () => {
    const { api, fetch } = clientReturning(jsonApiResponse(201, { data: lin }))

    await expect(api.inviteUser('lin@acme.com')).resolves.toEqual({
      id: 'u-2',
      email: 'lin@acme.com',
      roles: ['partner_user'],
    })
    const [url, init] = fetch.mock.calls[0]!
    expect(url).toBe('http://api.test/api/v1/users')
    expect(init?.method).toBe('POST')
    expect(JSON.parse(init?.body as string)).toEqual({
      data: { type: 'users', attributes: { email: 'lin@acme.com' } },
    })
  })
})

describe('operators', () => {
  const grace = {
    type: 'users',
    id: 'op-2',
    attributes: {
      email: 'grace@example.com',
      status: 'invited',
      lastSignedInAt: null,
      insertedAt: '2026-12-07T09:00:00Z',
    },
  }
  const parsed = {
    id: 'op-2',
    email: 'grace@example.com',
    status: 'invited',
    lastSignedInAt: null,
    insertedAt: '2026-12-07T09:00:00Z',
  }

  it('lists the operators with their status', async () => {
    const { api, fetch } = clientReturning(jsonApiResponse(200, { data: [grace] }))

    await expect(api.listOperators()).resolves.toEqual([parsed])
    expect(fetch.mock.calls[0]![0]).toBe('http://api.test/api/v1/operator/operators')
  })

  it('rejects an operator of an unknown status', async () => {
    const { api } = clientReturning(
      jsonApiResponse(200, { data: [{ ...grace, attributes: { ...grace.attributes, status: 'gone' } }] }),
    )

    await expect(api.listOperators()).rejects.toThrow('operator status')
  })

  it('invites an operator by email', async () => {
    const { api, fetch } = clientReturning(jsonApiResponse(201, { data: grace }))

    await expect(api.inviteOperator('grace@example.com')).resolves.toEqual(parsed)
    const [url, init] = fetch.mock.calls[0]!
    expect(url).toBe('http://api.test/api/v1/operator/operators')
    expect(init?.method).toBe('POST')
    expect(JSON.parse(init?.body as string)).toEqual({
      data: { type: 'users', attributes: { email: 'grace@example.com' } },
    })
  })

  it('revokes an operator and reads nothing back', async () => {
    const { api, fetch } = clientReturning(new Response(null, { status: 204 }))

    await expect(api.revokeOperator('op-2')).resolves.toBeUndefined()
    const [url, init] = fetch.mock.calls[0]!
    expect(url).toBe('http://api.test/api/v1/operator/operators/op-2')
    expect(init?.method).toBe('DELETE')
  })
})

const endpointResource = {
  type: 'webhookEndpoints',
  id: 'p-1',
  attributes: {
    url: 'https://shop.example/hooks',
    enabled: true,
    demoReceiver: false,
    demoFailureRate: 0,
    insertedAt: '2026-12-08T10:00:00Z',
    updatedAt: '2026-12-08T10:00:00Z',
  },
}

const eventResource = {
  type: 'webhookEvents',
  id: 'evt_1',
  attributes: {
    eventType: 'transaction.earned',
    status: 'failed',
    transactionId: 't-1',
    importId: null,
    insertedAt: '2026-12-08T10:00:00Z',
    updatedAt: '2026-12-08T11:00:00Z',
  },
}

describe('webhooks', () => {
  it("reads the partner's endpoint, without a secret", async () => {
    const { api, fetch } = clientReturning(jsonApiResponse(200, { data: endpointResource }))

    const endpoint = await api.getWebhookEndpoint()

    expect(fetch.mock.calls[0]?.[0]).toBe('http://api.test/api/v1/webhook-endpoint')
    expect(endpoint).toEqual({ ...endpointResource.attributes, id: 'p-1', secret: null })
  })

  it('sets the endpoint with a PUT of its attributes', async () => {
    const { api, fetch } = clientReturning(jsonApiResponse(200, { data: endpointResource }))

    await api.putWebhookEndpoint({ url: 'https://shop.example/hooks', demoReceiver: false })

    const init = fetch.mock.calls[0]?.[1]
    expect(init?.method).toBe('PUT')
    expect(JSON.parse(String(init?.body))).toEqual({
      data: {
        type: 'webhookEndpoints',
        attributes: { url: 'https://shop.example/hooks', demoReceiver: false },
      },
    })
  })

  it('rotates the secret and returns the new one, shown once', async () => {
    const withSecret = {
      ...endpointResource,
      attributes: { ...endpointResource.attributes, secret: 'whsec_new' },
    }
    const { api, fetch } = clientReturning(jsonApiResponse(200, { data: withSecret }))

    const endpoint = await api.rotateWebhookSecret()

    expect(fetch.mock.calls[0]?.[0]).toBe('http://api.test/api/v1/webhook-endpoint/secret-rotation')
    expect(fetch.mock.calls[0]?.[1]?.method).toBe('POST')
    expect(endpoint.secret).toBe('whsec_new')
  })

  it('reads the event of the end of an import, without a transaction', async () => {
    const attributes = {
      ...eventResource.attributes,
      eventType: 'import.completed',
      transactionId: null,
      importId: 'i-1',
    }
    const { api } = clientReturning(jsonApiResponse(202, { data: { ...eventResource, attributes } }))

    expect(await api.redeliverWebhookEvent('evt_1')).toEqual({ ...attributes, id: 'evt_1' })
  })

  it('lists the events a page at a time', async () => {
    const { api, fetch } = clientReturning(
      jsonApiResponse(200, {
        data: [eventResource],
        links: {
          first: '/api/v1/webhook-events?page[number]=1&page[size]=20',
          prev: null,
          next: null,
          last: null,
        },
        meta: { total: 1 },
      }),
    )

    const events = await api.listWebhookEvents({ number: 1, size: 20 })

    expect(fetch.mock.calls[0]?.[0]).toBe(
      'http://api.test/api/v1/webhook-events?page%5Bnumber%5D=1&page%5Bsize%5D=20',
    )
    expect(events.items).toEqual([{ ...eventResource.attributes, id: 'evt_1' }])
  })

  it('shows an event with its payload and attempts, and redelivers it', async () => {
    const attempt = {
      number: 1,
      url: 'https://shop.example/hooks',
      statusCode: 503,
      error: null,
      durationMs: 42,
      attemptedAt: '2026-12-08T10:00:05Z',
    }
    const detailed = {
      ...eventResource,
      attributes: { ...eventResource.attributes, payload: { id: 'evt_1' }, attempts: [attempt] },
    }
    const { api, fetch } = clientReturning(jsonApiResponse(200, { data: detailed }))

    const event = await api.getWebhookEvent('evt_1')
    expect(event.attempts).toEqual([attempt])
    expect(event.payload).toEqual({ id: 'evt_1' })

    fetch.mockResolvedValueOnce(jsonApiResponse(202, { data: eventResource }))
    await api.redeliverWebhookEvent('evt_1')
    expect(fetch.mock.calls[1]?.[0]).toBe('http://api.test/api/v1/webhook-events/evt_1/redelivery')
    expect(fetch.mock.calls[1]?.[1]?.method).toBe('POST')
  })

  it('lists what the demo receiver received for the partner, for an operator too', async () => {
    const attributes = {
      webhookId: 'evt_1',
      eventType: 'transaction.earned',
      verified: true,
      answeredWith: 204,
      receivedAt: '2026-12-08T10:00:05Z',
      payload: { id: 'evt_1' },
    }
    const resource = { type: 'demoDeliveries', id: 'd-1', attributes }
    const { api, fetch } = clientReturning(jsonApiResponse(200, { data: [resource] }))

    expect(await api.listDemoDeliveries()).toEqual([{ id: 'd-1', ...attributes }])
    expect(fetch.mock.calls[0]?.[0]).toBe('http://api.test/api/v1/demo-receiver/deliveries')

    fetch.mockResolvedValueOnce(jsonApiResponse(200, { data: [] }))
    await api.forPartner('p-1').listDemoDeliveries()
    expect(new Headers(fetch.mock.calls[1]?.[1]?.headers).get('X-Partner-Id')).toBe('p-1')
  })
})

describe("the member's own wallet", () => {
  it("requests the signed-in member's balances, naming no member, and parses them", async () => {
    const { api, fetch } = clientReturning(
      jsonApiResponse(200, {
        data: [
          {
            type: 'memberAccounts',
            id: 'a-1',
            attributes: { partnerName: 'Acme', programName: 'Acme Points', currency: 'ACME', balance: 40 },
          },
        ],
        links: { self: '/api/v1/me/wallets' },
      }),
    )

    expect(await api.listOwnAccounts()).toEqual([
      { partnerName: 'Acme', programName: 'Acme Points', currency: 'ACME', balance: 40 },
    ])
    expect(fetch.mock.calls[0]![0]).toBe('http://api.test/api/v1/me/wallets')
  })

  it("requests a page of the signed-in member's movements and parses them", async () => {
    const { api, fetch } = clientReturning(
      jsonApiResponse(200, {
        data: [
          {
            type: 'memberMovements',
            id: 't-2',
            attributes: {
              kind: 'reversal',
              amount: 20,
              partnerName: 'Acme',
              programName: 'Acme Points',
              currency: 'ACME',
              reason: 'refund',
              insertedAt: '2026-12-09T10:00:00Z',
            },
          },
        ],
        links: {
          first: '/api/v1/me/transactions?page[number]=1&page[size]=1',
          prev: null,
          next: '/api/v1/me/transactions?page[number]=2&page[size]=1',
          last: '/api/v1/me/transactions?page[number]=2&page[size]=1',
        },
        meta: { total: 2 },
      }),
    )

    const page = await api.listOwnMovements({ number: 1, size: 1 })

    expect(fetch.mock.calls[0]![0]).toBe(
      'http://api.test/api/v1/me/transactions?page%5Bnumber%5D=1&page%5Bsize%5D=1',
    )
    expect(page.total).toBe(2)
    expect(page.pages.next).toEqual({ number: 2, size: 1 })
    expect(page.items).toEqual([
      {
        id: 't-2',
        kind: 'reversal',
        amount: 20,
        partnerName: 'Acme',
        programName: 'Acme Points',
        currency: 'ACME',
        reason: 'refund',
        insertedAt: '2026-12-09T10:00:00Z',
      },
    ])
  })

  it('rejects a movement of an unknown kind', async () => {
    const { api } = clientReturning(
      jsonApiResponse(200, {
        data: [{ type: 'memberMovements', id: 't-1', attributes: { kind: 'gift' } }],
        links: {},
        meta: { total: 1 },
      }),
    )

    await expect(api.listOwnMovements()).rejects.toBeInstanceOf(ResponseFormatError)
  })
})

describe("the member's other emails", () => {
  it('sends another email of the member to /me/emails', async () => {
    const { api, fetch } = clientReturning(jsonApiResponse(202, { meta: { message: 'sent' } }))

    await api.addOwnEmail('ada@work.example')

    const [url, init] = fetch.mock.calls[0]!
    expect(url).toBe('http://api.test/api/v1/me/emails')
    expect(init?.method).toBe('POST')
    expect(JSON.parse(String(init?.body))).toEqual({
      data: { type: 'emails', attributes: { email: 'ada@work.example' } },
    })
  })

  it("sends a verification link's token to /email-verifications", async () => {
    const { api, fetch } = clientReturning(new Response(null, { status: 204 }))

    await api.verifyEmail('secret-1')

    const [url, init] = fetch.mock.calls[0]!
    expect(url).toBe('http://api.test/api/v1/email-verifications')
    expect(JSON.parse(String(init?.body))).toEqual({
      data: { type: 'emailVerifications', attributes: { token: 'secret-1' } },
    })
  })
})

describe('imports', () => {
  const importResource = {
    type: 'imports',
    id: 'i-1',
    attributes: {
      status: 'processing',
      totalRows: 2,
      pendingRows: 1,
      appliedRows: 1,
      failedRows: 0,
      insertedAt: '2026-12-10T10:00:00Z',
    },
  }
  const parsed = { id: 'i-1', ...importResource.attributes }

  it('uploads a file as it is, as JSON Lines, for the partner an operator acts for', async () => {
    const { api, fetch } = clientReturning(jsonApiResponse(202, { data: importResource }))
    const file = new File(['{"record":"customer"}'], 'customers.jsonl')

    await expect(api.forPartner('p-1').uploadImport(file)).resolves.toEqual(parsed)

    const [url, init] = fetch.mock.calls[0]!
    const headers = new Headers(init?.headers)
    expect(url).toBe('http://api.test/api/v1/imports')
    expect(init?.method).toBe('POST')
    expect(init?.body).toBe(file)
    expect(headers.get('Content-Type')).toBe('application/jsonl')
    expect(headers.get('Accept')).toBe(JSON_API)
    expect(headers.get('X-Partner-Id')).toBe('p-1')
  })

  it('lists a page of imports', async () => {
    const { api, fetch } = clientReturning(
      jsonApiResponse(200, {
        data: [importResource],
        links: { first: null, prev: null, next: null, last: null },
        meta: { total: 1 },
      }),
    )

    const page = await api.listImports({ number: 2, size: 10 })

    expect(page).toMatchObject({ items: [parsed], total: 1 })
    expect(decodeURIComponent(fetch.mock.calls[0]![0] as string)).toBe(
      'http://api.test/api/v1/imports?page[number]=2&page[size]=10',
    )
  })

  it('shows an import', async () => {
    const { api, fetch } = clientReturning(jsonApiResponse(200, { data: importResource }))

    await expect(api.getImport('i/1')).resolves.toEqual(parsed)
    expect(fetch.mock.calls[0]![0]).toBe('http://api.test/api/v1/imports/i%2F1')
  })

  it("lists a page of an import's rows, of a status", async () => {
    const customer = {
      line: 1,
      record: 'customer',
      customerReference: 'C-1',
      data: { name: 'Ada', email: null },
      status: 'failed',
      reason: 'email_required',
      transactionId: null,
    }
    const operation = {
      line: 2,
      record: 'operation',
      customerReference: 'C-1',
      data: { operationId: 'op-1', type: 'earn', currency: 'ACME', amount: 50, externalReference: null },
      status: 'applied',
      reason: null,
      transactionId: 't-1',
    }
    const { api, fetch } = clientReturning(
      jsonApiResponse(200, {
        data: [
          { type: 'importRows', id: 'i-1:1', attributes: customer },
          { type: 'importRows', id: 'i-1:2', attributes: operation },
        ],
        links: { first: null, prev: null, next: null, last: null },
        meta: { total: 2 },
      }),
    )

    const page = await api.listImportRows('i-1', 'failed', { number: 2, size: 10 })

    expect(page.items).toEqual([
      { id: 'i-1:1', ...customer },
      { id: 'i-1:2', ...operation },
    ])
    expect(decodeURIComponent(fetch.mock.calls[0]![0] as string)).toBe(
      'http://api.test/api/v1/imports/i-1/rows?page[number]=2&page[size]=10&filter[status]=failed',
    )
  })

  it('rejects an import of an unknown status', async () => {
    const { api } = clientReturning(
      jsonApiResponse(202, {
        data: { ...importResource, attributes: { ...importResource.attributes, status: 'lost' } },
      }),
    )

    await expect(api.uploadImport(new File([''], 'x.jsonl'))).rejects.toBeInstanceOf(ResponseFormatError)
  })
})
