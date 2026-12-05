import type { Page } from '../api/types.ts'

/**
 * The cache keys of the API's resources. A key's prefix covers everything
 * below it, so invalidating `members.all` refreshes every page of members.
 */
export const queryKeys = {
  health: ['health'] as const,
  // Who is signed in; null when nobody is.
  session: ['session'] as const,
  // The signed-in partner's API keys.
  apiKeys: ['apiKeys'] as const,
  // The signed-in partner's programs, which a movement does not change.
  programs: ['programs'] as const,
  // The operator's views of every partner and member (API D49).
  operator: {
    // Every partner page, which an onboarding changes.
    allPartners: ['operator', 'partners'] as const,
    partners: (page: Page | undefined) => ['operator', 'partners', page ?? null] as const,
    partner: (id: string) => ['operator', 'partner', id] as const,
    members: (page: Page | undefined) => ['operator', 'members', page ?? null] as const,
    member: (id: string) => ['operator', 'member', id] as const,
  },
  members: {
    all: ['members'] as const,
    page: (page: Page | undefined) => ['members', 'page', page ?? null] as const,
    one: (id: string) => ['members', 'one', id] as const,
    // The partner's activity, under `members` so an enrolment or a movement refreshes it.
    activity: ['members', 'activity'] as const,
    wallets: (id: string, page: Page | undefined) => ['members', 'one', id, 'wallets', page ?? null] as const,
    // Under `members`, so a movement that refreshes the balances refreshes the history too.
    transactions: (walletId: string, page: Page | undefined) =>
      ['members', 'wallet', walletId, 'transactions', page ?? null] as const,
  },
}
