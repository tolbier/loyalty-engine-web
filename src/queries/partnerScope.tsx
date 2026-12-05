import { createContext, type ReactNode, useContext, useMemo } from 'react'
import { type PartnerKeys, partnerKeys } from './keys.ts'

/** The signed-in user's own partner, when no operator chose one. */
export const OWN_PARTNER = 'own'

const PartnerScopeContext = createContext<string>(OWN_PARTNER)

/** Scopes the partner data of its children to a partner an operator manages (API D52). */
export function PartnerScope({ partnerId, children }: { partnerId: string; children: ReactNode }) {
  return <PartnerScopeContext.Provider value={partnerId}>{children}</PartnerScopeContext.Provider>
}

/** The cache keys of the partner whose data this part of the app shows. */
export function usePartnerKeys(): PartnerKeys {
  const scope = useContext(PartnerScopeContext)
  return useMemo(() => partnerKeys(scope), [scope])
}
