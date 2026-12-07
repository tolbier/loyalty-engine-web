import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { describeError } from '../components/describeError.ts'
import { replaceSession } from './sessionCache.ts'
import { type SessionApi, useSession } from './useSession.ts'

type Props = {
  api: SessionApi & { signOut: (csrfToken: string | null) => Promise<void> }
}

/** Who is signed in and a way out, or a way in. */
export function SessionBar({ api }: Props) {
  const session = useSession(api)
  const queryClient = useQueryClient()
  const signOut = useMutation({
    mutationFn: (csrfToken: string | null) => api.signOut(csrfToken),
    onSuccess: () => replaceSession(queryClient, null),
  })

  // Unknown while loading, or when the API cannot say: neither in nor out.
  if (session.data === undefined) return null
  if (session.data === null) return <Link to="/sign-in">Sign in</Link>

  const { user, csrfToken } = session.data
  return (
    <p className="session-bar">
      <span>Signed in as {user.email}</span>{' '}
      <button type="button" onClick={() => signOut.mutate(csrfToken)} disabled={signOut.isPending}>
        Sign out
      </button>
      {signOut.isError && <span role="alert"> Could not sign out: {describeError(signOut.error)}.</span>}
    </p>
  )
}
