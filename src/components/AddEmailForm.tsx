import { useMutation } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { ApiError } from '../api/errors.ts'
import { describeError } from './describeError.ts'
import { emailErrorFrom } from './PartnerUsers.tsx'

type Props = {
  addOwnEmail: (email: string) => Promise<void>
}

function requestErrorFrom(error: unknown): string {
  if (error instanceof ApiError && error.status === 429) {
    return 'Too many links were requested. Try again later.'
  }
  return `Could not send the link: ${describeError(error)}.`
}

/**
 * Adds another email of the member (API D67): the API sends it a link, and
 * opening it links the points a partner keeps under that email. The answer is
 * the same whether a partner enrolled the email or not.
 */
export function AddEmailForm({ addOwnEmail }: Props) {
  const [email, setEmail] = useState('')
  const [emailError, setEmailError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const add = useMutation({
    mutationFn: (email: string) => addOwnEmail(email),
    onSuccess: (_nothing, email) => {
      setEmail('')
      setSentTo(email)
    },
    onError: (error) => {
      const onEmail = emailErrorFrom(error)
      if (onEmail) setEmailError(onEmail)
      else setFormError(requestErrorFrom(error))
    },
  })
  const pending = add.isPending

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return

    const trimmed = email.trim()
    setFormError(null)
    setSentTo(null)
    if (!trimmed) return setEmailError('Email is required.')
    setEmailError(null)
    add.mutate(trimmed)
  }

  return (
    <section aria-labelledby="add-email-heading">
      <h2 id="add-email-heading">Add another email</h2>
      <p className="muted">Enrolled somewhere with another email? Add it to see those points here too.</p>
      <form onSubmit={submit} noValidate>
        <p>
          <label htmlFor="add-email">Email</label>{' '}
          <input
            id="add-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={emailError ? true : undefined}
            aria-describedby={emailError ? 'add-email-error' : undefined}
          />{' '}
          {emailError && (
            <span className="field-error" id="add-email-error">
              {emailError}
            </span>
          )}
        </p>
        <button type="submit" disabled={pending}>
          {pending ? 'Sending…' : 'Send verification link'}
        </button>
      </form>
      {formError && <p role="alert">{formError}</p>}
      {sentTo && (
        <p role="status">
          We sent a link to {sentTo}. Open it to add its points to your wallet. It works once, for a limited
          time.
        </p>
      )}
    </section>
  )
}
