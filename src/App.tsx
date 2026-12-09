import { Link, Navigate, NavLink, Route, Routes } from 'react-router'
import type { ApiClient } from './api/client.ts'
import { ApiStatus } from './components/ApiStatus.tsx'
import { Logo } from './components/Logo.tsx'
import { RepoLink } from './components/RepoLink.tsx'
import { operatorSection, partnerSection, sectionsFor, walletSection } from './sections/access.ts'
import { OperatorSection } from './sections/OperatorSection.tsx'
import { PartnerSection } from './sections/PartnerSection.tsx'
import { SectionGuard, SessionGate } from './sections/SectionGuard.tsx'
import { WalletSection } from './sections/WalletSection.tsx'
import { SessionBar } from './session/SessionBar.tsx'
import { SignInPage } from './session/SignInPage.tsx'
import { useSession } from './session/useSession.ts'
import { VerifyEmailPage } from './session/VerifyEmailPage.tsx'
import { ThemeSelect } from './theme/ThemeSelect.tsx'

type Props = {
  api: ApiClient
}

/**
 * The app's layout, a header with the logo, the sections, a link to the
 * project's repository, the API's status,
 * the theme, and the session over the page in `main` (D25), and its sections,
 * one per role, with the session of the
 * API's cookie and the sign-in page of its magic links. Each section opens
 * only to the roles that `sections/access.ts` allows, and a visitor without a
 * session goes to the sign-in page. The Operator and Partner sections serve
 * the staff, and the Wallet section a member's own points (API D67).
 */
export function App({ api }: Props) {
  return (
    <div className="app">
      <a className="skip-link" href="#content">
        Skip to content
      </a>
      <header className="app-header">
        <div className="app-header__inner">
          <h1 className="app-brand">
            <Link to="/" aria-label="Loyalty Engine">
              <Logo />
            </Link>
          </h1>
          <SectionNav api={api} />
          <div className="app-header__tools">
            <RepoLink />
            <ApiStatus getHealth={api.getHealth} />
            <ThemeSelect />
            <SessionBar api={api} />
          </div>
        </div>
      </header>
      <main id="content" className="app-main" tabIndex={-1}>
        <Routes>
          <Route index element={<Home api={api} />} />
          <Route
            path="operator/*"
            element={
              <SectionGuard api={api} section={operatorSection}>
                <OperatorSection api={api} />
              </SectionGuard>
            }
          />
          <Route
            path="partner/*"
            element={
              <SectionGuard api={api} section={partnerSection}>
                <OwnPartnerSection api={api} />
              </SectionGuard>
            }
          />
          <Route
            path="wallet"
            element={
              <SectionGuard api={api} section={walletSection}>
                <WalletSection api={api} />
              </SectionGuard>
            }
          />
          <Route path="sign-in" element={<SignInPage api={api} />} />
          <Route path="verify-email" element={<VerifyEmailPage api={api} />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
    </div>
  )
}

/** Links the sections the signed-in user may open, and nothing for a visitor. */
function SectionNav({ api }: Props) {
  const session = useSession(api)
  const allowed = session.data ? sectionsFor(session.data.user.roles) : []
  if (allowed.length === 0) return null

  return (
    <nav aria-label="Sections" className="tabs">
      {allowed.map((section) => (
        <NavLink key={section.path} to={section.path}>
          {section.label}
        </NavLink>
      ))}
    </nav>
  )
}

/** Opens the user's first section, or says that none is open to them. */
function Home({ api }: Props) {
  return (
    <SessionGate api={api}>
      {([first]) => (first ? <Navigate to={first.path} replace /> : <p>Your user has no sections yet.</p>)}
    </SessionGate>
  )
}

function NotFound() {
  return (
    <section>
      <h2>Page not found</h2>
      <Link to="/">Go to the start</Link>
    </section>
  )
}

/** The Partner section for the signed-in partner user's own partner. */
function OwnPartnerSection({ api }: { api: ApiClient }) {
  return <PartnerSection api={api} />
}
