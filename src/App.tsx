import { Link, Navigate, NavLink, Route, Routes } from 'react-router'
import type { ApiClient } from './api/client.ts'
import { ApiStatus } from './components/ApiStatus.tsx'
import { PartnerSection } from './sections/PartnerSection.tsx'
import { SessionBar } from './session/SessionBar.tsx'
import { SignInPage } from './session/SignInPage.tsx'

type Props = {
  api: ApiClient
}

/**
 * The app's layout and its sections, one per role, with the session of the
 * API's cookie and the sign-in page of its magic links. Only the Partner
 * section exists yet; the Operator and Wallet sections arrive with their API
 * sections, and guards by role with step 5.3.
 */
export function App({ api }: Props) {
  return (
    <main>
      <h1>Loyalty Engine</h1>
      <ApiStatus getHealth={api.getHealth} />
      <SessionBar api={api} />
      <nav aria-label="Sections">
        <NavLink to="/partner">Partner</NavLink>
      </nav>
      <Routes>
        <Route index element={<Navigate to="/partner" replace />} />
        <Route path="partner/*" element={<PartnerSection api={api} />} />
        <Route path="sign-in" element={<SignInPage api={api} />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </main>
  )
}

function NotFound() {
  return (
    <section>
      <h2>Page not found</h2>
      <Link to="/partner">Go to the partner section</Link>
    </section>
  )
}
