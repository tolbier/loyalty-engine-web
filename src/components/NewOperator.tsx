import { useMutation, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { Link } from 'react-router'
import type { Operator } from '../api/types.ts'
import { queryKeys } from '../queries/keys.ts'
import { describeError } from './describeError.ts'
import { emailErrorFrom } from './PartnerUsers.tsx'

type Props = {
  inviteOperator: (email: string) => Promise<Operator>
}

/**
 * The invitation of an operator on its own page (API D64): their email, who
 * is emailed a link to sign in, and a link back to the operators.
 */
export function NewOperator({ inviteOperator }: Props) {
  const queryClient = useQueryClient()
  const [email, setEmail] = useState('')
  const [emailError, setEmailError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [invited, setInvited] = useState<string | null>(null)
  const invitation = useMutation({
    mutationFn: (email: string) => inviteOperator(email),
    onSuccess: (_operator, email) => {
      setEmail('')
      setInvited(email)
      void queryClient.invalidateQueries({ queryKey: queryKeys.operator.operators })
    },
    onError: (error) => {
      const onEmail = emailErrorFrom(error)
      if (onEmail) setEmailError(onEmail)
      else setFormError(`Could not invite them: ${describeError(error)}.`)
    },
  })
  const pending = invitation.isPending

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return

    const trimmed = email.trim()
    setFormError(null)
    setInvited(null)
    if (!trimmed) return setEmailError('Email is required.')
    setEmailError(null)
    invitation.mutate(trimmed)
  }

  return (
    <section aria-labelledby="new-operator-heading">
      <h2 id="new-operator-heading">Invite an operator</h2>
      <p>They can act for every partner, and invite and revoke other operators.</p>
      <form onSubmit={submit} noValidate>
        <p>
          <label htmlFor="operator-email">Email</label>{' '}
          <input
            id="operator-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={emailError ? true : undefined}
            aria-describedby={emailError ? 'operator-email-error' : undefined}
          />{' '}
          {emailError && (
            <span className="field-error" id="operator-email-error">
              {emailError}
            </span>
          )}
        </p>
        <button type="submit" disabled={pending}>
          {pending ? 'Inviting…' : 'Invite'}
        </button>
      </form>
      {formError && <p role="alert">{formError}</p>}
      {invited && <p role="status">Invited {invited}: they will get an email to sign in.</p>}
      <p>
        <Link to=".." relative="path">
          Back to operators
        </Link>
      </p>
    </section>
  )
}
