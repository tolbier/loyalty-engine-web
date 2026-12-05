import type { ReactNode } from 'react'
import { Navigate } from 'react-router'
import { describeError } from '../components/describeError.ts'
import { type SessionApi, useSession } from '../session/useSession.ts'
import { type Section, sectionsFor } from './access.ts'

type SessionGateProps = {
  api: SessionApi
  /** What to show once the session is known, given the sections it may open. */
  children: (allowed: Section[]) => ReactNode
}

/**
 * Waits for the session of the API's cookie and sends a visitor without one to
 * the sign-in page. It shows nothing of the app until the API says who is
 * signed in, so no section loads its data for a visitor.
 */
export function SessionGate({ api, children }: SessionGateProps) {
  const session = useSession(api)

  if (session.isError) {
    return <p role="alert">Could not check your session: {describeError(session.error)}.</p>
  }
  if (session.data === undefined) return <p>Checking your session…</p>
  if (session.data === null) return <Navigate to="/sign-in" replace />
  return children(sectionsFor(session.data.user.roles))
}

type SectionGuardProps = {
  api: SessionApi
  section: Section
  children: ReactNode
}

/** Opens a section only to a user whose roles allow it. */
export function SectionGuard({ api, section, children }: SectionGuardProps) {
  return (
    <SessionGate api={api}>
      {(allowed) => (allowed.includes(section) ? children : <SectionNotAvailable />)}
    </SessionGate>
  )
}

function SectionNotAvailable() {
  return (
    <section aria-labelledby="not-available-heading">
      <h2 id="not-available-heading">Section not available</h2>
      <p>Your user cannot open this section.</p>
    </section>
  )
}
