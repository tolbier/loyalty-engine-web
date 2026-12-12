import type { ImportRowStatus, MemberFilter, Page } from '../api/types.ts'

/**
 * The cache keys of the API's resources. A key's prefix covers everything
 * below it, so invalidating `members.all` refreshes every page of members.
 */
export const queryKeys = {
  health: ['health'] as const,
  // The API's limits in force, which only a new configuration changes (API D71).
  settings: ['settings'] as const,
  // Who is signed in; null when nobody is.
  session: ['session'] as const,
  // The operator's views of every partner and member (API D49).
  operator: {
    // Every partner page, which an onboarding changes.
    allPartners: ['operator', 'partners'] as const,
    // The platform's summary, under the partners, so an onboarding refreshes it too.
    summary: ['operator', 'partners', 'summary'] as const,
    partners: (page: Page | undefined) => ['operator', 'partners', page ?? null] as const,
    partner: (id: string) => ['operator', 'partner', id] as const,
    members: (page: Page | undefined, { email, partnerId }: MemberFilter = {}) =>
      ['operator', 'members', email ?? null, partnerId ?? null, page ?? null] as const,
    member: (id: string) => ['operator', 'member', id] as const,
    // The operators, which an invitation or a revocation changes.
    operators: ['operator', 'operators'] as const,
    // The audit log, a page at a time, of every partner or of one.
    auditEntries: (page: Page | undefined, partnerId?: string) =>
      ['operator', 'auditEntries', partnerId ?? null, page ?? null] as const,
    // The ledger's reconciliation, which an operator runs again on demand.
    reconciliation: ['operator', 'reconciliation'] as const,
  },
  // The signed-in member's own balances and movements (API D67).
  wallet: {
    all: ['wallet'] as const,
    accounts: ['wallet', 'accounts'] as const,
    movements: (page: Page | undefined) => ['wallet', 'movements', page ?? null] as const,
  },
}

/**
 * The cache keys of one partner's data, under `['partner', scope]`: `own` for
 * the signed-in user's partner, or the id of the partner an operator manages
 * (API D52), so no partner's data is shown for another.
 */
export function partnerKeys(scope: string) {
  const members = ['partner', scope, 'members'] as const
  return {
    all: ['partner', scope] as const,
    // The partner's API keys.
    apiKeys: ['partner', scope, 'apiKeys'] as const,
    // The partner's users, whom an invitation adds to.
    users: ['partner', scope, 'users'] as const,
    // The partner's webhook endpoint, its events, and what the demo receiver took (API D62).
    webhooks: {
      all: ['partner', scope, 'webhooks'] as const,
      endpoint: ['partner', scope, 'webhooks', 'endpoint'] as const,
      events: (page: Page | undefined) => ['partner', scope, 'webhooks', 'events', page ?? null] as const,
      event: (id: string) => ['partner', scope, 'webhooks', 'event', id] as const,
      demoDeliveries: ['partner', scope, 'webhooks', 'demoDeliveries'] as const,
    },
    // The partner's imports, which an upload adds to (API D68).
    imports: {
      all: ['partner', scope, 'imports'] as const,
      page: (page: Page | undefined) => ['partner', scope, 'imports', 'page', page ?? null] as const,
      one: (id: string) => ['partner', scope, 'imports', 'one', id] as const,
      // Every page of an import's rows, which change as it advances.
      allRows: (id: string) => ['partner', scope, 'imports', 'rows', id] as const,
      rows: (id: string, status: ImportRowStatus | undefined, page: Page | undefined) =>
        ['partner', scope, 'imports', 'rows', id, status ?? null, page ?? null] as const,
    },
    // The partner's programs, which a movement does not change.
    programs: ['partner', scope, 'programs'] as const,
    members: {
      all: members,
      page: (page: Page | undefined) => [...members, 'page', page ?? null] as const,
      one: (id: string) => [...members, 'one', id] as const,
      // The partner's activity, under `members` so an enrolment or a movement refreshes it.
      activity: [...members, 'activity'] as const,
      wallets: (id: string, page: Page | undefined) =>
        [...members, 'one', id, 'wallets', page ?? null] as const,
      // Every transaction of the partner, under `members` so a movement refreshes it.
      partnerTransactions: (page: Page | undefined) =>
        [...members, 'partnerTransactions', page ?? null] as const,
      // Under `members`, so a movement that refreshes the balances refreshes the history too.
      transactions: (walletId: string, page: Page | undefined) =>
        [...members, 'wallet', walletId, 'transactions', page ?? null] as const,
    },
  }
}

export type PartnerKeys = ReturnType<typeof partnerKeys>
