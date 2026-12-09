import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { ApiError } from '../api/errors.ts'
import { describeError } from '../components/describeError.ts'
import { queryKeys } from '../queries/keys.ts'

type Props = {
  api: { verifyEmail: (token: string) => Promise<void> }
}

/** The token of the emailed link, which the API puts in the fragment. */
function tokenFrom(hash: string): string | null {
  return new URLSearchParams(hash.replace(/^#/, '')).get('token')
}

function errorFrom(error: unknown): string {
  if (error instanceof ApiError && error.errors.some((e) => e.code === 'invalid_verification_link')) {
    return 'This link has expired or was already used. Add the email again from your wallet.'
  }
  return `Could not verify the email: ${describeError(error)}.`
}

/**
 * The page an email verification link opens (API D67), without a session:
 * it sends the link's token once, which links the member enrolled with that
 * email to the user, and refreshes the wallet.
 */
export function VerifyEmailPage({ api }: Props) {
  const location = useLocation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  // Read once: the token leaves the address right away.
  const [token] = useState(() => tokenFrom(location.hash))
  const started = useRef(false)

  const verify = useMutation({
    mutationFn: (token: string) => api.verifyEmail(token),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.wallet.all }),
  })

  useEffect(() => {
    if (!token || started.current) return
    // A link works once, so a remount, as StrictMode does, must not send it again.
    started.current = true
    navigate(location.pathname, { replace: true })
    verify.mutate(token)
  }, [token, navigate, location.pathname, verify])

  return (
    <section aria-labelledby="verify-email-heading">
      <h2 id="verify-email-heading">Verify your email</h2>
      {!token && <p role="alert">This page needs the link from the verification email.</p>}
      {verify.isPending && <p>Verifying…</p>}
      {verify.isError && <p role="alert">{errorFrom(verify.error)}</p>}
      {verify.isSuccess && (
        <p role="status">
          Your email is verified. Its points now appear in your <Link to="/wallet">wallet</Link>.
        </p>
      )}
    </section>
  )
}
