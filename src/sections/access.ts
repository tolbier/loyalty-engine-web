/** A section of the app, under its own path, and the roles that may open it (D12). */
export type Section = {
  path: string
  label: string
  roles: readonly string[]
}

/**
 * The partner staff's section. Operators open it too until their own section
 * exists (step 6.1, D20).
 */
export const partnerSection: Section = {
  path: '/partner',
  label: 'Partner',
  roles: ['partner_user', 'operator'],
}

/** Every section, in the navigation's order. */
export const sections: readonly Section[] = [partnerSection]

/** The sections that any of the user's roles may open, in the navigation's order. */
export function sectionsFor(roles: readonly string[]): Section[] {
  return sections.filter((section) => section.roles.some((role) => roles.includes(role)))
}
