import type { ApiErrorObject } from './errors.ts'
import type {
  Account,
  Activity,
  ApiKey,
  AuditDetails,
  AuditEntry,
  Collection,
  CreatedApiKey,
  DemoDelivery,
  DetailedWebhookEvent,
  Enrolment,
  Entry,
  Health,
  Member,
  OperatorMember,
  OperatorPartner,
  Page,
  PartnerTransaction,
  PartnerUser,
  PlatformSummary,
  Program,
  ProgramActivity,
  Reconciliation,
  Session,
  Transaction,
  Wallet,
  WebhookAttempt,
  WebhookEndpoint,
  WebhookEvent,
} from './types.ts'
import {
  AUDIT_ACTIONS,
  AUDIT_ACTOR_TYPES,
  AUDIT_SUBJECT_TYPES,
  DISCREPANCY_KINDS,
  WEBHOOK_EVENT_STATUSES,
} from './types.ts'

/**
 * Parsers from JSON:API documents to the client's types. Each throws a
 * FormatProblem with a short reason when the document has another shape.
 */
export class FormatProblem extends Error {}

type Json = Record<string, unknown>

function object(value: unknown, what: string): Json {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new FormatProblem(`${what} is not an object`)
  }
  return value as Json
}

function array(value: unknown, what: string): unknown[] {
  if (!Array.isArray(value)) throw new FormatProblem(`${what} is not an array`)
  return value
}

function string(value: unknown, what: string): string {
  if (typeof value !== 'string') throw new FormatProblem(`${what} is not a string`)
  return value
}

function integer(value: unknown, what: string): number {
  if (!Number.isInteger(value)) throw new FormatProblem(`${what} is not an integer`)
  return value as number
}

function resource(value: unknown, type: string): Json {
  const data = object(value, `${type} resource`)
  if (data.type !== type) throw new FormatProblem(`resource is not of type ${type}`)
  return data
}

type Included = Json[]

function includedResources(document: Json): Included {
  const included = document.included === undefined ? [] : array(document.included, 'included')
  return included.map((entry) => object(entry, 'included resource'))
}

function parseAccount(value: unknown): Account {
  const attributes = object(resource(value, 'accounts').attributes, 'account attributes')
  return {
    currency: string(attributes.currency, 'account currency'),
    balance: integer(attributes.balance, 'account balance'),
  }
}

function includedAccounts(included: Included): Map<string, Account> {
  return new Map(
    included
      .filter((entry) => entry.type === 'accounts')
      .map((entry) => [string(entry.id, 'account id'), parseAccount(entry)]),
  )
}

/** A wallet with its balances, from the `accounts` resources the document includes. */
function parseWallet(value: unknown, accounts: Map<string, Account>): Wallet {
  const data = resource(value, 'wallets')
  const relationships = object(data.relationships, 'wallet relationships')
  const member = object(object(relationships.member, 'wallet member').data, 'wallet member data')
  const accountIds = array(
    object(relationships.accounts, 'wallet accounts').data,
    'wallet accounts data',
  ).map((ref) => string(object(ref, 'account reference').id, 'account reference id'))

  return {
    id: string(data.id, 'wallet id'),
    memberId: string(member.id, 'wallet member id'),
    accounts: accountIds.map((id) => {
      const account = accounts.get(id)
      if (!account) throw new FormatProblem(`account ${id} is not included`)
      return account
    }),
  }
}

function parseMember(value: unknown, included: Map<string, Wallet>): Member {
  const data = resource(value, 'members')
  const attributes = object(data.attributes, 'member attributes')
  const walletIds = array(
    object(object(data.relationships, 'member relationships').wallets, 'member wallets').data,
    'member wallets data',
  ).map((ref) => string(object(ref, 'wallet reference').id, 'wallet reference id'))

  return {
    id: string(data.id, 'member id'),
    name: string(attributes.name, 'member name'),
    email: string(attributes.email, 'member email'),
    wallets: walletIds.map((id) => {
      const wallet = included.get(id)
      if (!wallet) throw new FormatProblem(`wallet ${id} is not included`)
      return wallet
    }),
  }
}

function includedWallets(document: Json): Map<string, Wallet> {
  const included = includedResources(document)
  const accounts = includedAccounts(included)
  const wallets = included
    .filter((entry) => entry.type === 'wallets')
    .map((entry) => parseWallet(entry, accounts))
  return new Map(wallets.map((wallet) => [wallet.id, wallet]))
}

/** Reads `page[number]` and `page[size]` from a pagination link, or null. */
function parsePageLink(value: unknown, what: string): Page | null {
  if (value === null || value === undefined) return null
  const params = new URL(string(value, what), 'http://link.invalid').searchParams
  const number = Number(params.get('page[number]'))
  const size = Number(params.get('page[size]'))
  if (!Number.isInteger(number) || !Number.isInteger(size) || number < 1 || size < 1) {
    throw new FormatProblem(`${what} has no valid page`)
  }
  return { number, size }
}

function parseCollection<T>(document: Json, parseItem: (value: unknown) => T): Collection<T> {
  const links = object(document.links, 'links')
  return {
    items: array(document.data, 'data').map(parseItem),
    total: integer(object(document.meta, 'meta').total, 'meta.total'),
    pages: {
      first: parsePageLink(links.first, 'links.first'),
      prev: parsePageLink(links.prev, 'links.prev'),
      next: parsePageLink(links.next, 'links.next'),
      last: parsePageLink(links.last, 'links.last'),
    },
  }
}

function parseApiKeyResource(value: unknown): { key: ApiKey; attributes: Json } {
  const data = resource(value, 'apiKeys')
  const attributes = object(data.attributes, 'API key attributes')
  return {
    key: {
      id: string(data.id, 'API key id'),
      name: string(attributes.name, 'API key name'),
      prefix: string(attributes.prefix, 'API key prefix'),
      insertedAt: string(attributes.insertedAt, 'API key insertedAt'),
      lastUsedAt: nullableString(attributes.lastUsedAt, 'API key lastUsedAt'),
      revokedAt: nullableString(attributes.revokedAt, 'API key revokedAt'),
    },
    attributes,
  }
}

/** The partner's API keys, a document without pages. */
function parsePartnerUser(value: unknown): PartnerUser {
  const data = resource(value, 'users')
  const attributes = object(data.attributes, 'user attributes')
  return {
    id: string(data.id, 'user id'),
    email: string(attributes.email, 'user email'),
    roles: array(attributes.roles, 'user roles').map((role) => string(role, 'user role')),
  }
}

/** The users of a partner (API D59). */
export function parsePartnerUserList(body: unknown): PartnerUser[] {
  return array(object(body, 'document').data, 'data').map(parsePartnerUser)
}

/** A colleague invited to the partner (API D59). */
export function parsePartnerUserDocument(body: unknown): PartnerUser {
  return parsePartnerUser(object(body, 'document').data)
}

export function parseApiKeyList(body: unknown): ApiKey[] {
  const data = array(object(body, 'document').data, 'data')
  return data.map((value) => parseApiKeyResource(value).key)
}

export function parseApiKeyDocument(body: unknown): ApiKey {
  return parseApiKeyResource(object(body, 'document').data).key
}

/** A new API key, whose document carries its secret once. */
export function parseCreatedApiKeyDocument(body: unknown): CreatedApiKey {
  const { key, attributes } = parseApiKeyResource(object(body, 'document').data)
  return { ...key, key: string(attributes.key, 'API key secret') }
}

function parseProgram(value: unknown): Program {
  const data = resource(value, 'programs')
  const attributes = object(data.attributes, 'program attributes')
  return {
    id: string(data.id, 'program id'),
    name: string(attributes.name, 'program name'),
    currency: string(attributes.currency, 'program currency'),
  }
}

export function parseProgramCollection(body: unknown): Collection<Program> {
  return parseCollection(object(body, 'document'), parseProgram)
}

export function parseMemberDocument(body: unknown): Member {
  const document = object(body, 'document')
  return parseMember(document.data, includedWallets(document))
}

export function parseMemberCollection(body: unknown): Collection<Member> {
  const document = object(body, 'document')
  const included = includedWallets(document)
  return parseCollection(document, (value) => parseMember(value, included))
}

export function parseWalletCollection(body: unknown): Collection<Wallet> {
  const document = object(body, 'document')
  const accounts = includedAccounts(includedResources(document))
  return parseCollection(document, (value) => parseWallet(value, accounts))
}

function nullableString(value: unknown, what: string): string | null {
  return value === null ? null : string(value, what)
}

const TRANSACTION_KINDS = ['earn', 'redeem', 'reversal'] as const

function parseEntry(value: unknown): Entry {
  const entry = object(value, 'entry')
  return {
    account: string(entry.account, 'entry account'),
    amount: integer(entry.amount, 'entry amount'),
    currency: string(entry.currency, 'entry currency'),
  }
}

/** A transaction, with the member accounts it touched, from the document's `included`. */
function parseTransaction(value: unknown, accounts: Map<string, Account>): Transaction {
  const data = resource(value, 'transactions')
  const attributes = object(data.attributes, 'transaction attributes')
  const relationships = object(data.relationships, 'transaction relationships')
  const kind = TRANSACTION_KINDS.find((known) => known === attributes.kind)
  if (!kind) throw new FormatProblem('transaction kind is unknown')

  const accountIds = array(
    object(relationships.accounts, 'transaction accounts').data,
    'transaction accounts data',
  ).map((ref) => string(object(ref, 'account reference').id, 'account reference id'))
  const reverses = object(relationships.reverses, 'transaction reverses').data
  const entries = array(attributes.entries, 'transaction entries').map(parseEntry)

  return {
    id: string(data.id, 'transaction id'),
    kind,
    externalReference: nullableString(attributes.externalReference, 'transaction externalReference'),
    reason: nullableString(attributes.reason, 'transaction reason'),
    insertedAt: string(attributes.insertedAt, 'transaction insertedAt'),
    entries,
    accounts: accountIds.map((id) => {
      const account = accounts.get(id)
      if (!account) throw new FormatProblem(`account ${id} is not included`)
      return account
    }),
    points: entries
      .filter((entry) => accountIds.includes(entry.account))
      .map(({ amount, currency }) => ({ amount, currency })),
    reverses:
      reverses === null
        ? null
        : string(object(reverses, 'reversed transaction').id, 'reversed transaction id'),
  }
}

export function parseTransactionDocument(body: unknown): Transaction {
  const document = object(body, 'document')
  return parseTransaction(document.data, includedAccounts(includedResources(document)))
}

export function parseTransactionCollection(body: unknown): Collection<Transaction> {
  const document = object(body, 'document')
  const accounts = includedAccounts(includedResources(document))
  return parseCollection(document, (value) => parseTransaction(value, accounts))
}

function parseProgramActivity(value: unknown): ProgramActivity {
  const program = object(value, 'program activity')
  return {
    name: string(program.name, 'program activity name'),
    currency: string(program.currency, 'program activity currency'),
    earned: integer(program.earned, 'program activity earned'),
    redeemed: integer(program.redeemed, 'program activity redeemed'),
    outstanding: integer(program.outstanding, 'program activity outstanding'),
  }
}

/** The platform's summary for the operator (API D53). */
export function parsePlatformSummaryDocument(body: unknown): PlatformSummary {
  const data = resource(object(body, 'document').data, 'platformSummaries')
  const attributes = object(data.attributes, 'summary attributes')
  return {
    partnerCount: integer(attributes.partnerCount, 'summary partnerCount'),
    memberCount: integer(attributes.memberCount, 'summary memberCount'),
    programs: array(attributes.programs, 'summary programs').map((value) => {
      const program = object(value, 'platform program')
      return {
        partnerId: string(program.partnerId, 'platform program partnerId'),
        partnerName: string(program.partnerName, 'platform program partnerName'),
        ...parseProgramActivity(program),
      }
    }),
  }
}

const SUBJECT_TYPES = ['transactions', 'accounts'] as const

function oneOf<T extends string>(values: readonly T[], value: unknown, what: string): T {
  const text = string(value, what)
  if (!(values as readonly string[]).includes(text)) throw new FormatProblem(`${what} is unknown`)
  return text as T
}

/** The ledger's reconciliation for the operator (API D55). */
export function parseReconciliationDocument(body: unknown): Reconciliation {
  const data = resource(object(body, 'document').data, 'reconciliations')
  const attributes = object(data.attributes, 'reconciliation attributes')
  if (typeof attributes.reconciled !== 'boolean') {
    throw new FormatProblem('reconciliation reconciled is not a boolean')
  }
  return {
    reconciled: attributes.reconciled,
    discrepancies: array(attributes.discrepancies, 'reconciliation discrepancies').map((value) => {
      const discrepancy = object(value, 'discrepancy')
      const subject = object(discrepancy.subject, 'discrepancy subject')
      return {
        kind: oneOf(DISCREPANCY_KINDS, discrepancy.kind, 'discrepancy kind'),
        subject: {
          type: oneOf(SUBJECT_TYPES, subject.type, 'discrepancy subject type'),
          id: nullableString(subject.id, 'discrepancy subject id'),
        },
        currency: nullableString(discrepancy.currency, 'discrepancy currency'),
        expected: integer(discrepancy.expected, 'discrepancy expected'),
        actual: integer(discrepancy.actual, 'discrepancy actual'),
      }
    }),
  }
}

function parseAuditEntry(value: unknown): AuditEntry {
  const data = resource(value, 'auditEntries')
  const attributes = object(data.attributes, 'audit entry attributes')
  const actor = object(attributes.actor, 'audit entry actor')
  const subject = object(attributes.subject, 'audit entry subject')
  const partner = attributes.partner === null ? null : object(attributes.partner, 'audit entry partner')
  return {
    id: string(data.id, 'audit entry id'),
    action: oneOf(AUDIT_ACTIONS, attributes.action, 'audit entry action'),
    occurredAt: string(attributes.occurredAt, 'audit entry occurredAt'),
    actor: {
      type: oneOf(AUDIT_ACTOR_TYPES, actor.type, 'audit entry actor type'),
      id: string(actor.id, 'audit entry actor id'),
      label: string(actor.label, 'audit entry actor label'),
    },
    partner: partner && {
      id: string(partner.id, 'audit entry partner id'),
      name: nullableString(partner.name, 'audit entry partner name'),
    },
    subject: {
      type: oneOf(AUDIT_SUBJECT_TYPES, subject.type, 'audit entry subject type'),
      id: string(subject.id, 'audit entry subject id'),
    },
    details: parseAuditDetails(object(attributes.details, 'audit entry details')),
  }
}

// Keeps only the fields an entry's details name, each checked when present.
function parseAuditDetails(details: Json): AuditDetails {
  const parsed: AuditDetails = {}
  const text = (key: string) =>
    details[key] === undefined ? undefined : string(details[key], `audit entry details.${key}`)
  if (details.member !== undefined) {
    const member = object(details.member, 'audit entry details.member')
    parsed.member = {
      id: string(member.id, 'audit entry details.member.id'),
      email: string(member.email, 'audit entry details.member.email'),
    }
  }
  if (details.amount !== undefined) parsed.amount = integer(details.amount, 'audit entry details.amount')
  for (const key of [
    'currency',
    'program',
    'reversedTransactionId',
    'customerReference',
    'name',
    'partner',
    'email',
  ] as const) {
    const value = text(key)
    if (value !== undefined) parsed[key] = value
  }
  return parsed
}

/** A page of the audit log for the operator (API D57). */
export function parseAuditEntryCollection(body: unknown): Collection<AuditEntry> {
  return parseCollection(object(body, 'document'), parseAuditEntry)
}

/** The member of each included account, through its included wallet (API D50). */
function membersByAccount(included: Included): Map<string, string> {
  const memberByWallet = new Map(
    included
      .filter((entry) => entry.type === 'wallets')
      .map((entry) => {
        const member = object(
          object(object(entry.relationships, 'wallet relationships').member, 'wallet member').data,
          'wallet member data',
        )
        return [string(entry.id, 'wallet id'), string(member.id, 'wallet member id')] as const
      }),
  )
  const members = new Map<string, string>()
  for (const entry of included.filter((resource) => resource.type === 'accounts')) {
    const wallet = object(
      object(object(entry.relationships, 'account relationships').wallet, 'account wallet').data,
      'account wallet data',
    )
    const member = memberByWallet.get(string(wallet.id, 'account wallet id'))
    if (member) members.set(string(entry.id, 'account id'), member)
  }
  return members
}

export function parseActivityDocument(body: unknown): Activity {
  const data = resource(object(body, 'document').data, 'activities')
  const attributes = object(data.attributes, 'activity attributes')

  return {
    memberCount: integer(attributes.memberCount, 'activity memberCount'),
    programs: array(attributes.programs, 'activity programs').map(parseProgramActivity),
  }
}

/**
 * The partner's transactions, each with the member of the accounts it touched,
 * named as the partner enrolled them (API steps 7.26 and 7.27).
 */
export function parsePartnerTransactionCollection(body: unknown): Collection<PartnerTransaction> {
  const document = object(body, 'document')
  const included = includedResources(document)
  const accounts = includedAccounts(included)
  const members = membersByAccount(included)
  const enrolled = new Map(
    included
      .filter((entry) => entry.type === 'members')
      .map((entry) => {
        const attributes = object(entry.attributes, 'member attributes')
        const id = string(entry.id, 'member id')
        const member = {
          id,
          customerReference: string(attributes.customerReference, 'member customerReference'),
          name: string(attributes.name, 'member name'),
        }
        return [id, member] as const
      }),
  )

  return parseCollection(document, (value) => {
    const accountIds = array(
      object(
        object(object(value, 'transaction').relationships, 'transaction relationships').accounts,
        'transaction accounts',
      ).data,
      'transaction accounts data',
    ).map((ref) => string(object(ref, 'account reference').id, 'account reference id'))
    const memberId = accountIds.map((accountId) => members.get(accountId)).find((m) => m !== undefined)
    const member = memberId === undefined ? undefined : enrolled.get(memberId)
    if (memberId !== undefined && !member) throw new FormatProblem(`member ${memberId} is not included`)
    return { ...parseTransaction(value, accounts), member: member ?? null }
  })
}

/** A partner with its programs, from the `programs` resources the document includes. */
function parseOperatorPartner(value: unknown, programs: Map<string, Program>): OperatorPartner {
  const data = resource(value, 'partners')
  const attributes = object(data.attributes, 'partner attributes')
  const programIds = array(
    object(object(data.relationships, 'partner relationships').programs, 'partner programs').data,
    'partner programs data',
  ).map((ref) => string(object(ref, 'program reference').id, 'program reference id'))

  return {
    id: string(data.id, 'partner id'),
    name: string(attributes.name, 'partner name'),
    memberCount: integer(attributes.memberCount, 'partner memberCount'),
    programs: programIds.map((id) => {
      const program = programs.get(id)
      if (!program) throw new FormatProblem(`program ${id} is not included`)
      return program
    }),
  }
}

function includedPrograms(document: Json): Map<string, Program> {
  const programs = includedResources(document)
    .filter((entry) => entry.type === 'programs')
    .map(parseProgram)
  return new Map(programs.map((program) => [program.id, program]))
}

export function parseOperatorPartnerDocument(body: unknown): OperatorPartner {
  const document = object(body, 'document')
  return parseOperatorPartner(document.data, includedPrograms(document))
}

export function parseOperatorPartnerCollection(body: unknown): Collection<OperatorPartner> {
  const document = object(body, 'document')
  const programs = includedPrograms(document)
  return parseCollection(document, (value) => parseOperatorPartner(value, programs))
}

function parseEnrolment(value: unknown): Enrolment {
  const enrolment = object(value, 'enrolment')
  return {
    partnerId: string(enrolment.partnerId, 'enrolment partnerId'),
    partnerName: nullableString(enrolment.partnerName, 'enrolment partnerName'),
    customerReference: string(enrolment.customerReference, 'enrolment customerReference'),
    name: string(enrolment.name, 'enrolment name'),
  }
}

function parseOperatorMember(value: unknown, wallets: Map<string, Wallet>): OperatorMember {
  const data = resource(value, 'members')
  const attributes = object(data.attributes, 'member attributes')
  const walletIds = array(
    object(object(data.relationships, 'member relationships').wallets, 'member wallets').data,
    'member wallets data',
  ).map((ref) => string(object(ref, 'wallet reference').id, 'wallet reference id'))

  return {
    id: string(data.id, 'member id'),
    email: string(attributes.email, 'member email'),
    enrolments: array(attributes.enrolments, 'member enrolments').map(parseEnrolment),
    wallets: walletIds.map((id) => {
      const wallet = wallets.get(id)
      if (!wallet) throw new FormatProblem(`wallet ${id} is not included`)
      return wallet
    }),
  }
}

export function parseOperatorMemberDocument(body: unknown): OperatorMember {
  const document = object(body, 'document')
  return parseOperatorMember(document.data, includedWallets(document))
}

export function parseOperatorMemberCollection(body: unknown): Collection<OperatorMember> {
  const document = object(body, 'document')
  const wallets = includedWallets(document)
  return parseCollection(document, (value) => parseOperatorMember(value, wallets))
}

export function parseHealthDocument(body: unknown): Health {
  const meta = object(object(body, 'document').meta, 'meta')
  return { status: string(meta.status, 'meta.status') }
}

export function parseErrorDocument(body: unknown): ApiErrorObject[] {
  const errors = array(object(body, 'document').errors, 'errors')
  if (errors.length === 0) throw new FormatProblem('errors is empty')

  return errors.map((value) => {
    const error = object(value, 'error')
    const status = Number(string(error.status, 'error status'))
    const parsed: ApiErrorObject = {
      status: integer(status, 'error status'),
      code: string(error.code, 'error code'),
      title: string(error.title, 'error title'),
    }
    if (error.detail !== undefined) parsed.detail = string(error.detail, 'error detail')
    if (error.source !== undefined) {
      parsed.pointer = string(object(error.source, 'error source').pointer, 'error pointer')
    }
    return parsed
  })
}

/** The current user and, with the session cookie, its CSRF token (API D42). */
export function parseSessionDocument(body: unknown): Session {
  const document = object(body, 'document')
  const data = resource(document.data, 'users')
  const attributes = object(data.attributes, 'user attributes')
  const meta = document.meta === undefined ? {} : object(document.meta, 'meta')
  return {
    user: {
      id: string(data.id, 'user id'),
      email: string(attributes.email, 'user email'),
      roles: array(attributes.roles, 'user roles').map((role) => string(role, 'role')),
    },
    csrfToken: meta.csrfToken === undefined ? null : string(meta.csrfToken, 'meta.csrfToken'),
  }
}

/** An answer whose document carries nothing the client needs, such as a 202 or a 204. */
export function parseNothing(_body: unknown): void {}

function boolean(value: unknown, what: string): boolean {
  if (typeof value !== 'boolean') throw new FormatProblem(`${what} is not a boolean`)
  return value
}

function nullableInteger(value: unknown, what: string): number | null {
  return value === null ? null : integer(value, what)
}

function parseWebhookEndpointResource(value: unknown): WebhookEndpoint {
  const data = resource(value, 'webhookEndpoints')
  const attributes = object(data.attributes, 'webhook endpoint attributes')
  return {
    id: string(data.id, 'webhook endpoint id'),
    url: string(attributes.url, 'webhook endpoint url'),
    enabled: boolean(attributes.enabled, 'webhook endpoint enabled'),
    demoReceiver: boolean(attributes.demoReceiver, 'webhook endpoint demoReceiver'),
    insertedAt: string(attributes.insertedAt, 'webhook endpoint insertedAt'),
    updatedAt: string(attributes.updatedAt, 'webhook endpoint updatedAt'),
    secret: attributes.secret === undefined ? null : string(attributes.secret, 'webhook endpoint secret'),
  }
}

/** The partner's webhook endpoint, with its secret only when it was just rotated (API D62). */
export function parseWebhookEndpointDocument(body: unknown): WebhookEndpoint {
  return parseWebhookEndpointResource(object(body, 'document').data)
}

function parseWebhookEventResource(value: unknown): { event: WebhookEvent; attributes: Json } {
  const data = resource(value, 'webhookEvents')
  const attributes = object(data.attributes, 'webhook event attributes')
  return {
    event: {
      id: string(data.id, 'webhook event id'),
      eventType: string(attributes.eventType, 'webhook event eventType'),
      status: oneOf(WEBHOOK_EVENT_STATUSES, attributes.status, 'webhook event status'),
      transactionId: string(attributes.transactionId, 'webhook event transactionId'),
      insertedAt: string(attributes.insertedAt, 'webhook event insertedAt'),
      updatedAt: string(attributes.updatedAt, 'webhook event updatedAt'),
    },
    attributes,
  }
}

/** The partner's webhook events, newest first, a page at a time. */
export function parseWebhookEventCollection(body: unknown): Collection<WebhookEvent> {
  return parseCollection(object(body, 'document'), (value) => parseWebhookEventResource(value).event)
}

/** An event without its details, as a redelivery answers. */
export function parseWebhookEventDocument(body: unknown): WebhookEvent {
  return parseWebhookEventResource(object(body, 'document').data).event
}

function parseWebhookAttempt(value: unknown): WebhookAttempt {
  const attempt = object(value, 'webhook attempt')
  return {
    number: integer(attempt.number, 'webhook attempt number'),
    url: string(attempt.url, 'webhook attempt url'),
    statusCode: nullableInteger(attempt.statusCode, 'webhook attempt statusCode'),
    error: nullableString(attempt.error, 'webhook attempt error'),
    durationMs: nullableInteger(attempt.durationMs, 'webhook attempt durationMs'),
    attemptedAt: string(attempt.attemptedAt, 'webhook attempt attemptedAt'),
  }
}

/** An event with its payload and its attempts. */
export function parseDetailedWebhookEventDocument(body: unknown): DetailedWebhookEvent {
  const { event, attributes } = parseWebhookEventResource(object(body, 'document').data)
  return {
    ...event,
    payload: attributes.payload,
    attempts: array(attributes.attempts, 'webhook event attempts').map(parseWebhookAttempt),
  }
}

function parseDemoDelivery(value: unknown): DemoDelivery {
  const data = resource(value, 'demoDeliveries')
  const delivery = object(data.attributes, 'demo delivery attributes')
  return {
    id: string(data.id, 'demo delivery id'),
    webhookId: nullableString(delivery.webhookId, 'demo delivery webhookId'),
    eventType: nullableString(delivery.eventType, 'demo delivery eventType'),
    verified: boolean(delivery.verified, 'demo delivery verified'),
    answeredWith: integer(delivery.answeredWith, 'demo delivery answeredWith'),
    receivedAt: string(delivery.receivedAt, 'demo delivery receivedAt'),
    payload: delivery.payload,
  }
}

/** What the demo receiver took for a partner, newest first, as `demoDeliveries` resources. */
export function parseDemoDeliveryList(body: unknown): DemoDelivery[] {
  return array(object(body, 'document').data, 'data').map(parseDemoDelivery)
}
