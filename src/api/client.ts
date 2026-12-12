import { apiBaseUrl } from '../config.ts'
import { ApiError, NetworkError, ResponseFormatError } from './errors.ts'
import {
  parseApiKeyDocument,
  parseApiKeyList,
  parseCreatedApiKeyDocument,
  parsePartnerUserDocument,
  parsePartnerUserList,
  parseSessionDocument,
} from './parsers/identity.ts'
import { parseImportCollection, parseImportDocument, parseImportRowCollection } from './parsers/imports.ts'
import {
  parseActivityDocument,
  parseMemberCollection,
  parseMemberDocument,
  parsePartnerTransactionCollection,
  parseProgramCollection,
  parseTransactionCollection,
  parseTransactionDocument,
  parseWalletCollection,
} from './parsers/ledger.ts'
import {
  parseAuditEntryCollection,
  parseOperatorDocument,
  parseOperatorList,
  parseOperatorMemberCollection,
  parseOperatorMemberDocument,
  parseOperatorPartnerCollection,
  parseOperatorPartnerDocument,
  parsePlatformSummaryDocument,
  parseReconciliationDocument,
} from './parsers/operator.ts'
import {
  FormatProblem,
  parseErrorDocument,
  parseHealthDocument,
  parseNothing,
  parseSettingsDocument,
} from './parsers/shared.ts'
import { parseMemberAccountList, parseMemberMovementCollection } from './parsers/wallet.ts'
import {
  parseDemoDeliveryList,
  parseDetailedWebhookEventDocument,
  parseWebhookEndpointDocument,
  parseWebhookEventCollection,
  parseWebhookEventDocument,
} from './parsers/webhooks.ts'
import type {
  Activity,
  ApiKey,
  ApiSettings,
  AuditEntry,
  Collection,
  CreatedApiKey,
  DemoDelivery,
  DetailedWebhookEvent,
  Health,
  Import,
  ImportRow,
  ImportRowStatus,
  Member,
  MemberAccount,
  MemberFilter,
  MemberMovement,
  Movement,
  NewEnrolment,
  NewPartner,
  Operator,
  OperatorMember,
  OperatorPartner,
  Page,
  PartnerTransaction,
  PartnerUser,
  PlatformSummary,
  Program,
  Reconciliation,
  Reversal,
  Session,
  Transaction,
  Wallet,
  WebhookEndpoint,
  WebhookEndpointChange,
  WebhookEvent,
} from './types.ts'

const JSON_API = 'application/vnd.api+json'
const JSON_LINES = 'application/jsonl'

export type ApiClientOptions = {
  baseUrl: string
  fetch: typeof globalThis.fetch
}

/**
 * The only module that knows the API's URLs and JSON:API documents. Every
 * request sends credentials, so the API's session cookie goes along, and every
 * write sends the CSRF token of the last session the API returned, which a
 * write with the cookie needs (API D42, D45). Each call
 * resolves with typed values, or rejects with an ApiError (the API answered
 * with an error document), a NetworkError (no response), or a
 * ResponseFormatError (a response of an unexpected shape).
 */
export function createApiClient(options: ApiClientOptions): ApiClient {
  // The CSRF token of the session the API last returned; signing out forgets it.
  const session: SessionState = { csrfToken: null }
  return {
    ...createApiMethods(options, null, session),
    forPartner: (partnerId: string) => createApiMethods(options, partnerId, session),
  }
}

/** The session state that every client of one API shares, scoped or not. */
type SessionState = { csrfToken: string | null }

/**
 * The API's operations. With a partner id, every request names it in
 * `X-Partner-Id`, so an operator acts for that partner (API D52).
 */
function createApiMethods(
  { baseUrl, fetch }: ApiClientOptions,
  partnerId: string | null,
  sessionState: SessionState,
) {
  async function request<T>(
    path: string,
    parse: (body: unknown) => T,
    init: {
      method?: string
      body?: unknown
      /** A JSON Lines file to send as it is, instead of a document (API D68). */
      file?: Blob
      page?: Page
      /** JSON:API filters, such as `{ email: 'ada' }`, sent as `filter[email]`. */
      filter?: Record<string, string>
      idempotencyKey?: string
      csrfToken?: string | null
    } = {},
  ): Promise<T> {
    const url = new URL(baseUrl + path)
    if (init.page) {
      url.searchParams.set('page[number]', String(init.page.number))
      url.searchParams.set('page[size]', String(init.page.size))
    }
    for (const [name, value] of Object.entries(init.filter ?? {}))
      url.searchParams.set(`filter[${name}]`, value)

    const headers: Record<string, string> = { Accept: JSON_API }
    if (init.file) headers['Content-Type'] = JSON_LINES
    else if (init.body !== undefined) headers['Content-Type'] = JSON_API
    if (init.idempotencyKey !== undefined) headers['Idempotency-Key'] = init.idempotencyKey
    const method = init.method ?? 'GET'
    const csrfToken = init.csrfToken ?? (method === 'GET' ? null : sessionState.csrfToken)
    if (csrfToken) headers['X-CSRF-Token'] = csrfToken
    if (partnerId) headers['X-Partner-Id'] = partnerId

    let response: Response
    try {
      response = await fetch(url.toString(), {
        method,
        headers,
        // The session cookie lives on the API's host, on the same site as the app (API D42).
        credentials: 'include',
        body: init.file ?? (init.body === undefined ? undefined : JSON.stringify(init.body)),
      })
    } catch (cause) {
      throw new NetworkError({ cause })
    }

    // A 204 has no document.
    if (response.status === 204) return parse(null)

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

  // Reads a session document and remembers its CSRF token for later writes.
  const parseSession = (body: unknown): Session => {
    const session = parseSessionDocument(body)
    sessionState.csrfToken = session.csrfToken
    return session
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

    // The API's limits in force, the same for every signed-in user (API D71).
    getSettings: (): Promise<ApiSettings> => request('/api/v1/settings', parseSettingsDocument),

    listMembers: (page?: Page): Promise<Collection<Member>> =>
      request('/api/v1/members', parseMemberCollection, { page }),

    getMember: (id: string): Promise<Member> => request(memberPath(id), parseMemberDocument),

    listMemberWallets: (memberId: string, page?: Page): Promise<Collection<Wallet>> =>
      request(`${memberPath(memberId)}/wallets`, parseWalletCollection, { page }),

    enrolMember: (member: NewEnrolment): Promise<Member> =>
      request('/api/v1/members', parseMemberDocument, {
        method: 'POST',
        body: { data: { type: 'members', attributes: member } },
      }),

    // A partner has a few programs; the largest page holds them all (API D45).
    listAllPartners: (page?: Page): Promise<Collection<OperatorPartner>> =>
      request('/api/v1/operator/partners', parseOperatorPartnerCollection, { page }),

    // Creates the partner, its first program, and its invited user (API D51).
    onboardPartner: (partner: NewPartner): Promise<OperatorPartner> =>
      request('/api/v1/operator/partners', parseOperatorPartnerDocument, {
        method: 'POST',
        body: {
          data: {
            type: 'partners',
            attributes: Object.fromEntries(Object.entries(partner).filter(([, value]) => value !== '')),
          },
        },
      }),

    getAnyPartner: (id: string): Promise<OperatorPartner> =>
      request(`/api/v1/operator/partners/${encodeURIComponent(id)}`, parseOperatorPartnerDocument),

    // With an email, the members whose email contains it, in any case (API D54).
    listAllMembers: (
      page?: Page,
      { email, partnerId }: MemberFilter = {},
    ): Promise<Collection<OperatorMember>> =>
      request('/api/v1/operator/members', parseOperatorMemberCollection, {
        page,
        filter: { ...(email && { email }), ...(partnerId && { partner: partnerId }) },
      }),

    getAnyMember: (id: string): Promise<OperatorMember> =>
      request(`/api/v1/operator/members/${encodeURIComponent(id)}`, parseOperatorMemberDocument),

    // The platform's partners, members, and points per program (API D53).
    getPlatformSummary: (): Promise<PlatformSummary> =>
      request('/api/v1/operator/summary', parsePlatformSummaryDocument),

    // With a partner id, only that partner's entries (API D57).
    listAuditEntries: (page?: Page, partnerId?: string): Promise<Collection<AuditEntry>> =>
      request('/api/v1/operator/audit-entries', parseAuditEntryCollection, {
        page,
        filter: partnerId ? { partner: partnerId } : undefined,
      }),

    // The operators, whom any operator invites and revokes, never themselves (API D64).
    listOperators: (): Promise<Operator[]> => request('/api/v1/operator/operators', parseOperatorList),

    inviteOperator: (email: string): Promise<Operator> =>
      request('/api/v1/operator/operators', parseOperatorDocument, {
        method: 'POST',
        body: { data: { type: 'users', attributes: { email } } },
      }),

    revokeOperator: (id: string): Promise<void> =>
      request(`/api/v1/operator/operators/${encodeURIComponent(id)}`, parseNothing, { method: 'DELETE' }),

    // Checks every transaction and balance against the entries (API D55).
    getReconciliation: (): Promise<Reconciliation> =>
      request('/api/v1/operator/reconciliation', parseReconciliationDocument),

    // The signed-in member's own balances and movements (API D67).
    listOwnAccounts: (): Promise<MemberAccount[]> => request('/api/v1/me/wallets', parseMemberAccountList),

    listOwnMovements: (page?: Page): Promise<Collection<MemberMovement>> =>
      request('/api/v1/me/transactions', parseMemberMovementCollection, { page }),

    // Another email of the member, verified by the link the API sends to it (API D67).
    addOwnEmail: (email: string): Promise<void> =>
      request('/api/v1/me/emails', parseNothing, {
        method: 'POST',
        body: { data: { type: 'emails', attributes: { email } } },
      }),

    // Needs no session: the token of the emailed link names the user.
    verifyEmail: (token: string): Promise<void> =>
      request('/api/v1/email-verifications', parseNothing, {
        method: 'POST',
        body: { data: { type: 'emailVerifications', attributes: { token } } },
      }),

    getActivity: (): Promise<Activity> => request('/api/v1/activity', parseActivityDocument),

    // Every transaction of the partner, newest first (API step 7.26).
    listTransactions: (page?: Page): Promise<Collection<PartnerTransaction>> =>
      request('/api/v1/transactions', parsePartnerTransactionCollection, { page }),

    // Read whole, in one page as large as the API allows.
    listPrograms: (page: Page): Promise<Collection<Program>> =>
      request('/api/v1/programs', parseProgramCollection, { page }),

    earnPoints: move('earn'),

    redeemPoints: move('redeem'),

    listWalletTransactions: (walletId: string, page?: Page): Promise<Collection<Transaction>> =>
      request(`${walletPath(walletId)}/transactions`, parseTransactionCollection, { page }),

    // The partner's API keys, which only its users manage (API D47).
    listApiKeys: (): Promise<ApiKey[]> => request('/api/v1/api-keys', parseApiKeyList),

    // Without ranges the key is accepted from any address (API step 11.3).
    createApiKey: (name: string, allowedIps: string[] = []): Promise<CreatedApiKey> =>
      request('/api/v1/api-keys', parseCreatedApiKeyDocument, {
        method: 'POST',
        body: {
          data: { type: 'apiKeys', attributes: allowedIps.length > 0 ? { name, allowedIps } : { name } },
        },
      }),

    // Replaces an active key's address ranges; empty accepts it from any address.
    setApiKeyAllowedIps: (id: string, allowedIps: string[]): Promise<ApiKey> =>
      request(`/api/v1/api-keys/${encodeURIComponent(id)}`, parseApiKeyDocument, {
        method: 'PATCH',
        body: { data: { type: 'apiKeys', id, attributes: { allowedIps } } },
      }),

    revokeApiKey: (id: string): Promise<ApiKey> =>
      request(`/api/v1/api-keys/${encodeURIComponent(id)}`, parseApiKeyDocument, { method: 'DELETE' }),

    // Deletes a revoked key for good: the API archives it (API step 8.17).
    archiveApiKey: (id: string): Promise<void> =>
      request(`/api/v1/api-keys/${encodeURIComponent(id)}/archival`, parseNothing, { method: 'POST' }),

    // The partner's users, whom its users list and invite (API D59).
    listPartnerUsers: (): Promise<PartnerUser[]> => request('/api/v1/users', parsePartnerUserList),

    inviteUser: (email: string): Promise<PartnerUser> =>
      request('/api/v1/users', parsePartnerUserDocument, {
        method: 'POST',
        body: { data: { type: 'users', attributes: { email } } },
      }),

    // The partner's webhook endpoint, which only its users and operators set (API D62).
    getWebhookEndpoint: (): Promise<WebhookEndpoint> =>
      request('/api/v1/webhook-endpoint', parseWebhookEndpointDocument),

    putWebhookEndpoint: (change: WebhookEndpointChange): Promise<WebhookEndpoint> =>
      request('/api/v1/webhook-endpoint', parseWebhookEndpointDocument, {
        method: 'PUT',
        body: { data: { type: 'webhookEndpoints', attributes: change } },
      }),

    // Answers the new secret, which the API shows only this once.
    rotateWebhookSecret: (): Promise<WebhookEndpoint> =>
      request('/api/v1/webhook-endpoint/secret-rotation', parseWebhookEndpointDocument, { method: 'POST' }),

    listWebhookEvents: (page?: Page): Promise<Collection<WebhookEvent>> =>
      request('/api/v1/webhook-events', parseWebhookEventCollection, { page }),

    getWebhookEvent: (id: string): Promise<DetailedWebhookEvent> =>
      request(`/api/v1/webhook-events/${encodeURIComponent(id)}`, parseDetailedWebhookEventDocument),

    // Sends a failed event again, under the same id; any other answers 409.
    redeliverWebhookEvent: (id: string): Promise<WebhookEvent> =>
      request(`/api/v1/webhook-events/${encodeURIComponent(id)}/redelivery`, parseWebhookEventDocument, {
        method: 'POST',
      }),

    // What the demo receiver took for the partner, kept in the API's memory, which only the
    // partner reads (API step 8.8).
    listDemoDeliveries: (): Promise<DemoDelivery[]> =>
      request('/api/v1/demo-receiver/deliveries', parseDemoDeliveryList),

    // A file of customers and operations, which the API applies in the background (API D68).
    uploadImport: (file: File): Promise<Import> =>
      request('/api/v1/imports', parseImportDocument, { method: 'POST', file }),

    listImports: (page?: Page): Promise<Collection<Import>> =>
      request('/api/v1/imports', parseImportCollection, { page }),

    getImport: (id: string): Promise<Import> =>
      request(`/api/v1/imports/${encodeURIComponent(id)}`, parseImportDocument),

    // With a status, only the rows of it.
    listImportRows: (id: string, status?: ImportRowStatus, page?: Page): Promise<Collection<ImportRow>> =>
      request(`/api/v1/imports/${encodeURIComponent(id)}/rows`, parseImportRowCollection, {
        page,
        filter: status && { status },
      }),

    // Sign-in with magic links (API D42): the session lives in the API's cookie.
    requestSignInLink: (email: string): Promise<void> =>
      request('/api/v1/sign-in-links', parseNothing, {
        method: 'POST',
        body: { data: { type: 'signInLinks', attributes: { email } } },
      }),

    signIn: (token: string): Promise<Session> =>
      request('/api/v1/sessions', parseSession, {
        method: 'POST',
        body: { data: { type: 'sessions', attributes: { token } } },
      }),

    getCurrentUser: (): Promise<Session> => request('/api/v1/me', parseSession),

    signOut: async (csrfToken: string | null): Promise<void> => {
      await request('/api/v1/sessions/current', parseNothing, { method: 'DELETE', csrfToken })
      sessionState.csrfToken = null
    },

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

/** The API's operations, for the signed-in user's own partner or for a chosen one. */
export type ApiMethods = ReturnType<typeof createApiMethods>

/** The client: the operations, and the same operations for a partner an operator chooses. */
export type ApiClient = ApiMethods & { forPartner: (partnerId: string) => ApiMethods }

/** The client for the configured API. */
export const api: ApiClient = createApiClient({
  baseUrl: apiBaseUrl,
  fetch: (input, init) => globalThis.fetch(input, init),
})
