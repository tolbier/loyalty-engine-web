import { apiBaseUrl } from '../config.ts'
import { ApiError, NetworkError, ResponseFormatError } from './errors.ts'
import {
  FormatProblem,
  parseErrorDocument,
  parseHealthDocument,
  parseMemberCollection,
  parseMemberDocument,
  parseTransactionCollection,
  parseTransactionDocument,
  parseWalletCollection,
} from './jsonApi.ts'
import type {
  Collection,
  Health,
  Member,
  Movement,
  NewMember,
  Page,
  Reversal,
  Transaction,
  Wallet,
} from './types.ts'

const JSON_API = 'application/vnd.api+json'

export type ApiClientOptions = {
  baseUrl: string
  fetch: typeof globalThis.fetch
}

/**
 * The only module that knows the API's URLs and JSON:API documents. Each call
 * resolves with typed values, or rejects with an ApiError (the API answered
 * with an error document), a NetworkError (no response), or a
 * ResponseFormatError (a response of an unexpected shape).
 */
export function createApiClient({ baseUrl, fetch }: ApiClientOptions) {
  async function request<T>(
    path: string,
    parse: (body: unknown) => T,
    init: { method?: string; body?: unknown; page?: Page; idempotencyKey?: string } = {},
  ): Promise<T> {
    const url = new URL(baseUrl + path)
    if (init.page) {
      url.searchParams.set('page[number]', String(init.page.number))
      url.searchParams.set('page[size]', String(init.page.size))
    }

    const headers: Record<string, string> = { Accept: JSON_API }
    if (init.body !== undefined) headers['Content-Type'] = JSON_API
    if (init.idempotencyKey !== undefined) headers['Idempotency-Key'] = init.idempotencyKey

    let response: Response
    try {
      response = await fetch(url.toString(), {
        method: init.method ?? 'GET',
        headers,
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
      })
    } catch (cause) {
      throw new NetworkError({ cause })
    }

    let body: unknown
    try {
      body = await response.json()
    } catch {
      throw new ResponseFormatError(response.status, 'the body is not JSON')
    }

    try {
      if (!response.ok) throw new ApiError(response.status, parseErrorDocument(body))
      return parse(body)
    } catch (error) {
      if (error instanceof FormatProblem) {
        throw new ResponseFormatError(response.status, error.message)
      }
      throw error
    }
  }

  const memberPath = (id: string) => `/api/v1/members/${encodeURIComponent(id)}`
  const walletPath = (id: string) => `/api/v1/wallets/${encodeURIComponent(id)}`

  // Every movement carries the key of its intent, so a retry is applied once (D17).
  const move =
    (action: 'earn' | 'redeem') =>
    (walletId: string, movement: Movement, idempotencyKey: string): Promise<Transaction> =>
      request(`${walletPath(walletId)}/${action}`, parseTransactionDocument, {
        method: 'POST',
        body: { data: { type: 'transactions', attributes: movement } },
        idempotencyKey,
      })

  return {
    getHealth: (): Promise<Health> => request('/api/health', parseHealthDocument),

    listMembers: (page?: Page): Promise<Collection<Member>> =>
      request('/api/v1/members', parseMemberCollection, { page }),

    getMember: (id: string): Promise<Member> => request(memberPath(id), parseMemberDocument),

    listMemberWallets: (memberId: string, page?: Page): Promise<Collection<Wallet>> =>
      request(`${memberPath(memberId)}/wallets`, parseWalletCollection, { page }),

    createMember: (member: NewMember): Promise<Member> =>
      request('/api/v1/members', parseMemberDocument, {
        method: 'POST',
        body: { data: { type: 'members', attributes: member } },
      }),

    earnPoints: move('earn'),

    redeemPoints: move('redeem'),

    listWalletTransactions: (walletId: string, page?: Page): Promise<Collection<Transaction>> =>
      request(`${walletPath(walletId)}/transactions`, parseTransactionCollection, { page }),

    reverseTransaction: (
      transactionId: string,
      reversal: Reversal,
      idempotencyKey: string,
    ): Promise<Transaction> =>
      request(
        `/api/v1/transactions/${encodeURIComponent(transactionId)}/reversal`,
        parseTransactionDocument,
        {
          method: 'POST',
          body: { data: { type: 'transactions', attributes: reversal } },
          idempotencyKey,
        },
      ),
  }
}

export type ApiClient = ReturnType<typeof createApiClient>

/** The client for the configured API. */
export const api: ApiClient = createApiClient({
  baseUrl: apiBaseUrl,
  fetch: (input, init) => globalThis.fetch(input, init),
})
