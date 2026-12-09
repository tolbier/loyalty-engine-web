/** A section of the app, under its own path, and the roles that may open it (D12). */
export type Section = {
  path: string
  label: string
  roles: readonly string[]
}

/** The operator's section: every partner and member (API D49, step 6.1). */
export const operatorSection: Section = {
  path: '/operator',
  label: 'Operator',
  roles: ['operator'],
}

/**
 * The partner staff's section, for their own partner. Operators manage a
 * partner they choose from the Operator section instead, since the API needs
 * them to name it (API D60).
 */
export const partnerSection: Section = {
  path: '/partner',
  label: 'Partner',
  roles: ['partner_user'],
}

/** The member's own section: their balances and history in every program (API D67). */
export const walletSection: Section = {
  path: '/wallet',
  label: 'Wallet',
  roles: ['member'],
}

/** Every section, in the navigation's order. */
export const sections: readonly Section[] = [operatorSection, partnerSection, walletSection]

/** The sections that any of the user's roles may open, in the navigation's order. */
export function sectionsFor(roles: readonly string[]): Section[] {
  return sections.filter((section) => section.roles.some((role) => roles.includes(role)))
}
