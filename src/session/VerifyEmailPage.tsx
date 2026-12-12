import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { ApiError } from '../api/errors.ts'
import { describeError } from '../components/describeError.ts'
import { queryKeys } from '../queries/keys.ts'
import { useLinkToken } from './useLinkToken.ts'

type Props = {
  api: { verifyEmail: (token: string) => Promise<void> }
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
  const queryClient = useQueryClient()

  const verify = useMutation({
    mutationFn: (token: string) => api.verifyEmail(token),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.wallet.all }),
  })

  const received = useLinkToken(verify.mutate)

  return (
    <section aria-labelledby="verify-email-heading">
      <h2 id="verify-email-heading">Verify your email</h2>
      {!received && <p role="alert">This page needs the link from the verification email.</p>}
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
