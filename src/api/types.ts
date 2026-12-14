/** The balance of a wallet in one program's currency. */
export type Account = {
  currency: string
  balance: number
}

export type Wallet = {
  id: string
  memberId: string
  accounts: Account[]
}

export type Member = {
  id: string
  name: string
  email: string
  wallets: Wallet[]
}

// The partner enrols its customer with its own reference (API D46).
export type NewEnrolment = {
  customerReference: string
  name: string
  email: string
}

/** A loyalty program of the partner, whose points are in its currency (API D45). */
export type Program = {
  id: string
  name: string
  currency: string
}

/** A partner's API key for its systems, without its secret (API D47). */
export type ApiKey = {
  id: string
  name: string
  /** `le_live_<id>`, the start of the key, to recognize it. */
  prefix: string
  insertedAt: string
  lastUsedAt: string | null
  revokedAt: string | null
  /** The IPv4 or IPv6 ranges the key is accepted from, in canonical CIDR form; empty for any address (API step 11.3). */
  allowedIps: string[]
}

/** A new API key with its secret, which the API shows only once. */
export type CreatedApiKey = ApiKey & { key: string }

/** The operator's filters of members: an email's text and a partner (API D54, step 7.25). */
export type MemberFilter = { email?: string; partnerId?: string }

export type Page = {
  number: number
  size: number
}

export type Collection<T> = {
  items: T[]
  total: number
  pages: {
    first: Page | null
    prev: Page | null
    next: Page | null
    last: Page | null
  }
}

export type Health = {
  status: string
}

/**
 * The API's limits in force that the client follows (API D71): an import
 * file's largest size and number of lines, and the largest page of a list.
 */
export type ApiSettings = {
  imports: { maxBytes: number; maxLines: number }
  pagination: { maxSize: number }
}

/** The points to earn or redeem in one program's currency. */
export type Movement = {
  currency: string
  amount: number
  externalReference?: string
}

/** One double-entry posting of a transaction. */
export type Entry = {
  account: string
  amount: number
  currency: string
}

/** Points that a transaction put into (positive) or took from a member account. */
export type Points = {
  amount: number
  currency: string
}

/** A ledger transaction, with the balances of the member accounts it touched. */
export type Transaction = {
  id: string
  kind: 'earn' | 'redeem' | 'reversal'
  externalReference: string | null
  reason: string | null
  insertedAt: string
  entries: Entry[]
  accounts: Account[]
  /** The entries of the member accounts: what the member gained or lost. */
  points: Points[]
  /** The id of the transaction this one reverses, or null. */
  reverses: string | null
}

/** A partner as the operator sees it, with its programs (API D49). */
/** What an operator gives to onboard a partner (API D51); empty optional values are left out. */
export type NewPartner = {
  name: string
  /** The first program's name; the partner's when empty. */
  programName: string
  currency: string
  /** The first partner user, who is invited by email; none when empty. */
  userEmail: string
}

export type OperatorPartner = {
  id: string
  name: string
  memberCount: number
  programs: Program[]
}

/** A partner's enrolment of a member: the name and reference the partner gave. */
export type Enrolment = {
  partnerId: string
  partnerName: string | null
  customerReference: string
  name: string
}

/** A member as the operator sees them: every enrolment and every balance (API D49). */
export type OperatorMember = {
  id: string
  email: string
  enrolments: Enrolment[]
  wallets: Wallet[]
}

/** A program's net points: reversals already subtracted (API D50). */
export type ProgramActivity = {
  name: string
  currency: string
  earned: number
  redeemed: number
  outstanding: number
}

/** A member as the partner enrolled them, which names a transaction's member (API step 7.27). */
export type TransactionMember = { id: string; customerReference: string; name: string }

/** A transaction of the partner, with the member it moved points for. */
export type PartnerTransaction = Transaction & { member: TransactionMember | null }

/** The partner's activity summary of GET /api/v1/activity. */
export type Activity = {
  memberCount: number
  programs: ProgramActivity[]
}

/** A program's net points on the platform, with the partner that owns it (API D53). */
export type PlatformProgram = ProgramActivity & { partnerId: string; partnerName: string }

/** The platform's summary of GET /api/v1/operator/summary (API D53). */
export type PlatformSummary = {
  partnerCount: number
  memberCount: number
  programs: PlatformProgram[]
}

/** The actions the audit log records (API D57). */
export const AUDIT_ACTIONS = [
  'member_enrolled',
  'member_renamed',
  'points_earned',
  'points_redeemed',
  'transaction_reversed',
  'partner_onboarded',
  'api_key_created',
  'api_key_revoked',
  'api_key_archived',
  'api_key_allowed_ips_set',
  'operator_invited',
  'operator_revoked',
  'signed_in_with_demo_link',
  'personal_token_created',
  'personal_token_revoked',
  'user_invited',
  'webhook_endpoint_set',
  'webhook_secret_rotated',
  'webhook_event_redelivered',
  'import_created',
] as const

export type AuditAction = (typeof AUDIT_ACTIONS)[number]

/** Who acts: a user, an API key, or, since API step 11.27, a system actor, in a job or a task. */
export const AUDIT_ACTOR_TYPES = ['users', 'apiKeys', 'system'] as const

export const AUDIT_SUBJECT_TYPES = [
  'members',
  'transactions',
  'partners',
  'apiKeys',
  'personalTokens',
  'users',
  'webhookEndpoints',
  'webhookEvents',
  'imports',
] as const

/**
 * An entry of the audit log of GET /api/v1/operator/audit-entries (API D57):
 * who did what, for which partner, on what, and when. The actor's label is
 * the user's email or the API key's name when it acted, or a system actor's
 * name, such as `seed`, which acts by a fixed id in its job or task; the partner is null
 * for a user of no partner, such as an operator.
 */
export type AuditEntry = {
  id: string
  action: AuditAction
  occurredAt: string
  actor: { type: (typeof AUDIT_ACTOR_TYPES)[number]; id: string; label: string }
  partner: { id: string; name: string | null } | null
  subject: { type: (typeof AUDIT_SUBJECT_TYPES)[number]; id: string }
  details: AuditDetails
}

/**
 * What an audit entry's action changed, as it was then (API D58); each action
 * names only its own fields, and an entry recorded before API step 7.23 none.
 */
export type AuditDetails = {
  /** A movement's or an enrolment's member. */
  member?: { id: string; email: string }
  /** A movement's signed amount, currency, and program. */
  amount?: number
  currency?: string
  program?: string
  reversedTransactionId?: string
  customerReference?: string
  /** An API key's or a personal token's name, or a renamed member's new name. */
  name?: string
  /** A renamed member's name before (API step 11.27). */
  previousName?: string
  /** An API key's address ranges, empty for any address (API step 11.3). */
  allowedIps?: string[]
  /** An invited colleague's or operator's email (API D59, D64). */
  email?: string
  /** An onboarded partner's name, with its program and currency. */
  partner?: string
  /** A webhook endpoint's URL, and whether it was left enabled (API D62). */
  url?: string
  enabled?: boolean
  /** A redelivered webhook event's id. */
  eventId?: string
  /** The number of rows of an uploaded import (API D68). */
  totalRows?: number
}

/** The kinds of discrepancy the reconciliation finds (API D55). */
export const DISCREPANCY_KINDS = ['unbalanced_transaction', 'balance_mismatch'] as const

export type DiscrepancyKind = (typeof DISCREPANCY_KINDS)[number]

/**
 * A discrepancy of the ledger: a transaction whose entries do not add up to
 * zero, or an account whose balance differs from its entries' sum. The
 * subject's id is `null` when the API cannot name it.
 */
export type Discrepancy = {
  kind: DiscrepancyKind
  subject: { type: 'transactions' | 'accounts'; id: string | null }
  currency: string | null
  expected: number
  actual: number
}

/** The ledger's reconciliation of GET /api/v1/operator/reconciliation (API D55). */
export type Reconciliation = {
  reconciled: boolean
  discrepancies: Discrepancy[]
}

/** The reason codes of the API's catalog (its D32), never renamed or deleted. */
export const REVERSAL_REASONS = ['refund', 'reward_not_delivered', 'correction', 'fraud', 'other'] as const

export type ReversalReason = (typeof REVERSAL_REASONS)[number]

export type Reversal = {
  reason: ReversalReason
  externalReference?: string
}

/** The signed-in person, with the roles that decide the sections they see. */
/** A user of a partner, as the partner's users list them (API D59). */
export type PartnerUser = {
  id: string
  email: string
  roles: string[]
}

export const OPERATOR_STATUSES = ['invited', 'active'] as const

/** An operator, invited until they first sign in, then active (API D64). */
export type Operator = {
  id: string
  email: string
  status: (typeof OPERATOR_STATUSES)[number]
  lastSignedInAt: string | null
  insertedAt: string
}

export type CurrentUser = {
  id: string
  email: string
  roles: string[]
}

/**
 * The session of the API's cookie: the user, and the CSRF token that requests
 * changing state send with the cookie. The API sends no token without a cookie.
 */
export type Session = {
  user: CurrentUser
  csrfToken: string | null
}

/**
 * A partner's webhook endpoint (API D62), one per partner, whose id is the
 * partner's. Its secret comes only when it is rotated; `demoReceiver` tells
 * whether it is the demo receiver, every partner's default (API step 8.5),
 * and `demoFailureRate` which percentage of the deliveries it fails at random,
 * 0 for the partner's own URL (API step 8.25).
 */
export type WebhookEndpoint = {
  id: string
  url: string
  enabled: boolean
  demoReceiver: boolean
  demoFailureRate: number
  insertedAt: string
  updatedAt: string
  /** The `whsec_` secret, only in the answer to a rotation. */
  secret: string | null
}

/** The endpoint's changes a partner user sends; the API keeps what is left out. */
export type WebhookEndpointChange = {
  url?: string
  enabled?: boolean
  demoReceiver?: boolean
  /** With `demoReceiver: true`, the percentage of deliveries it fails, from 0 to 100. */
  demoFailureRate?: number
}

export const WEBHOOK_EVENT_STATUSES = ['pending', 'delivered', 'failed'] as const

/** An event of a movement, or of the end of an import, sent to the partner's endpoint (API D62). */
export type WebhookEvent = {
  id: string
  eventType: string
  status: (typeof WEBHOOK_EVENT_STATUSES)[number]
  /** The movement's; null for the end of an import (API D68). */
  transactionId: string | null
  /** The import's, for the end of one; otherwise null. */
  importId: string | null
  insertedAt: string
  updatedAt: string
}

/** One attempt to deliver an event: the endpoint's answer, or why there was none. */
export type WebhookAttempt = {
  number: number
  url: string
  statusCode: number | null
  error: string | null
  durationMs: number | null
  attemptedAt: string
}

/** An event shown alone, with the payload every attempt sends and its attempts. */
export type DetailedWebhookEvent = WebhookEvent & { payload: unknown; attempts: WebhookAttempt[] }

/**
 * A delivery the demo receiver took for the partner (API step 8.5); its id is the receiver's, since
 * an event arrives once per attempt.
 */
export type DemoDelivery = {
  id: string
  webhookId: string | null
  eventType: string | null
  verified: boolean
  answeredWith: number
  receivedAt: string
  payload: unknown
}

export const IMPORT_STATUSES = ['processing', 'completed'] as const

/**
 * A file of a partner's customers and operations (API D68), with how many of
 * its rows are pending, applied, and failed. It is completed when none is
 * pending, even if some failed.
 */
export type Import = {
  id: string
  status: (typeof IMPORT_STATUSES)[number]
  totalRows: number
  pendingRows: number
  appliedRows: number
  failedRows: number
  insertedAt: string
}

export const IMPORT_ROW_STATUSES = ['pending', 'applied', 'failed'] as const

export type ImportRowStatus = (typeof IMPORT_ROW_STATUSES)[number]

/**
 * A row of an import (API D68): a customer or an operation on one, as its file
 * had it, and what it did. The reason is the API's code of why it failed, and
 * the transaction the one of an applied operation.
 */
export type ImportRow = {
  id: string
  line: number
  customerReference: string
  status: ImportRowStatus
  reason: string | null
  transactionId: string | null
} & (
  | { record: 'customer'; data: { name: string | null; email: string | null } }
  | {
      record: 'operation'
      data: {
        operationId: string
        type: 'earn' | 'redeem'
        currency: string
        amount: number
        externalReference: string | null
      }
    }
)

/** A member's own balance in one program, of GET /api/v1/me/wallets (API D67). */
export type MemberAccount = {
  partnerName: string
  programName: string
  currency: string
  balance: number
}

/**
 * A member's own movement, of GET /api/v1/me/transactions (API D67): the
 * points it moved for them, signed, and where.
 */
export type MemberMovement = {
  id: string
  kind: Transaction['kind']
  amount: number
  partnerName: string
  programName: string
  currency: string
  reason: string | null
  insertedAt: string
}
