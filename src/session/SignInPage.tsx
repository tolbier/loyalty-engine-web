import { useMutation, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { useNavigate } from 'react-router'
import { ApiError } from '../api/errors.ts'
import type { Session } from '../api/types.ts'
import { describeError } from '../components/describeError.ts'
import { replaceSession } from './sessionCache.ts'
import { useLinkToken } from './useLinkToken.ts'

export type SignInApi = {
  getCurrentUser: () => Promise<Session>
  requestSignInLink: (email: string) => Promise<void>
  signIn: (token: string) => Promise<Session>
  signOut: (csrfToken: string | null) => Promise<void>
}

type Props = {
  api: SignInApi
}

/**
 * Signs in with magic links (API D42): asks for a link by email, and, opened
 * from the link, exchanges its token for the session cookie and opens the app.
 */
export function SignInPage({ api }: Props) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const signIn = useMutation({
    mutationFn: (token: string) => api.signIn(token),
    onSuccess: (session) => {
      replaceSession(queryClient, session)
      navigate('/', { replace: true })
    },
  })

  useLinkToken(signIn.mutate)

  return (
    <section aria-labelledby="sign-in-heading">
      <h2 id="sign-in-heading">Sign in</h2>
      {signIn.isPending && <p>Signing in…</p>}
      {signIn.isError && <p role="alert">{linkErrorFrom(signIn.error)}</p>}
      {!signIn.isPending && !signIn.isSuccess && <RequestLinkForm api={api} />}
    </section>
  )
}

function linkErrorFrom(error: unknown): string {
  if (error instanceof ApiError && error.errors.some((e) => e.code === 'invalid_sign_in_link')) {
    return 'This sign-in link has expired or was already used. Request a new one below.'
  }
  return `Could not sign in: ${describeError(error)}.`
}

function requestErrorFrom(error: unknown): string {
  if (error instanceof ApiError && error.status === 429) {
    return 'Too many sign-in links were requested. Try again later.'
  }
  return `Could not send the link: ${describeError(error)}.`
}

/** Asks for a link; the answer is the same whether the email belongs to a user or not. */
function RequestLinkForm({ api }: Props) {
  const [email, setEmail] = useState('')
  const [emailError, setEmailError] = useState<string | null>(null)
  const request = useMutation({ mutationFn: (email: string) => api.requestSignInLink(email) })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (request.isPending) return
    const trimmed = email.trim()
    if (!trimmed) {
      setEmailError('Enter your email.')
      return
    }
    setEmailError(null)
    request.mutate(trimmed)
  }

  return (
    <form onSubmit={submit} noValidate aria-label="Request a sign-in link">
      <p>
        <label htmlFor="sign-in-email">Email</label>{' '}
        <input
          id="sign-in-email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value)
            request.reset()
          }}
          aria-invalid={emailError ? true : undefined}
          aria-describedby={emailError ? 'sign-in-email-error' : undefined}
        />{' '}
        {emailError && (
          <span className="field-error" id="sign-in-email-error">
            {emailError}
          </span>
        )}
      </p>
      <button type="submit" disabled={request.isPending}>
        {request.isPending ? 'Sending…' : 'Send sign-in link'}
      </button>
      {request.isSuccess && (
        <p role="status">
          If {request.variables} belongs to a user, we sent a sign-in link to it. It works once, for a limited
          time.
        </p>
      )}
      {request.isError && <p role="alert">{requestErrorFrom(request.error)}</p>}
    </form>
  )
}
