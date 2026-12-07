import { useMutation } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { ApiError } from '../api/errors.ts'
import type { NewPartner, OperatorPartner } from '../api/types.ts'
import { describeError } from './describeError.ts'

type Props = {
  onboardPartner: (partner: NewPartner) => Promise<OperatorPartner>
  onCreated: (partner: OperatorPartner) => void
}

type Field = keyof NewPartner
type FieldErrors = Partial<Record<Field, string>>

// Mirrors the API's rules for a quicker answer; the API still decides.
const MAX_LENGTH = 100
const CURRENCY_FORMAT = /^[A-Z0-9]{2,10}$/
const EMAIL_FORMAT = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const EMPTY: NewPartner = { name: '', programName: '', currency: '', userEmail: '' }

function checkLocally({ name, programName, currency, userEmail }: NewPartner): FieldErrors {
  const errors: FieldErrors = {}
  if (!name) errors.name = 'Name is required.'
  else if ([...name].length > MAX_LENGTH) errors.name = `Name must be at most ${MAX_LENGTH} characters.`
  if ([...programName].length > MAX_LENGTH)
    errors.programName = `Program name must be at most ${MAX_LENGTH} characters.`
  if (!currency) errors.currency = 'Currency is required.'
  else if (!CURRENCY_FORMAT.test(currency))
    errors.currency = 'Currency must be 2 to 10 capital letters or digits.'
  if (userEmail && !EMAIL_FORMAT.test(userEmail)) errors.userEmail = 'Email is not valid.'
  return errors
}

const FIELDS: Field[] = ['name', 'programName', 'currency', 'userEmail']

const TAKEN: Record<Field, string> = {
  name: 'This name is already used by another partner.',
  programName: 'This program name is already used.',
  currency: 'This currency is already used.',
  userEmail: 'This email is already used by another user.',
}

/** Field errors from a 422, by source.pointer; null when the error is not one. */
function fieldErrorsFrom(error: unknown): FieldErrors | null {
  if (!(error instanceof ApiError) || error.status !== 422) return null
  const errors: FieldErrors = {}
  for (const e of error.errors) {
    const field = FIELDS.find((f) => e.pointer === `/data/attributes/${f}`)
    if (!field) return null
    errors[field] = e.code === 'taken' ? TAKEN[field] : (e.detail ?? e.title)
  }
  return errors
}

/**
 * Onboards a partner with its first program and, given an email, its first
 * user, who is invited by email (API D51); hands the partner over only after
 * the API confirms it.
 */
export function OnboardingForm({ onboardPartner, onCreated }: Props) {
  const [values, setValues] = useState<NewPartner>(EMPTY)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const creation = useMutation({
    mutationFn: (partner: NewPartner) => onboardPartner(partner),
    onSuccess: (partner) => {
      setValues(EMPTY)
      onCreated(partner)
    },
    onError: (error) => {
      const serverErrors = fieldErrorsFrom(error)
      if (serverErrors) setFieldErrors(serverErrors)
      else setFormError(`Could not onboard the partner: ${describeError(error)}.`)
    },
  })
  const pending = creation.isPending

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return

    const partner: NewPartner = {
      name: values.name.trim(),
      programName: values.programName.trim(),
      currency: values.currency.trim(),
      userEmail: values.userEmail.trim(),
    }
    const localErrors = checkLocally(partner)
    setFieldErrors(localErrors)
    setFormError(null)
    if (Object.keys(localErrors).length > 0) return

    creation.mutate(partner)
  }

  const field = (name: Field, label: string, type: string, hint?: string) => {
    const error = fieldErrors[name]
    const errorId = `partner-${name}-error`
    return (
      <p>
        <label htmlFor={`partner-${name}`}>{label}</label>{' '}
        <input
          id={`partner-${name}`}
          type={type}
          value={values[name]}
          placeholder={hint}
          onChange={(e) => setValues((v) => ({ ...v, [name]: e.target.value }))}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
        />{' '}
        {error && (
          <span className="field-error" id={errorId}>
            {error}
          </span>
        )}
      </p>
    )
  }

  return (
    <section aria-labelledby="onboarding-heading">
      <h2 id="onboarding-heading">Onboard a partner</h2>
      <form onSubmit={submit} noValidate>
        {field('name', 'Partner name', 'text')}
        {field('programName', 'Program name', 'text', "The partner's name")}
        {field('currency', 'Currency', 'text', 'ACME')}
        {field('userEmail', 'First user email', 'email', 'Optional; gets an invitation')}
        <button type="submit" disabled={pending}>
          {pending ? 'Onboarding…' : 'Onboard partner'}
        </button>
      </form>
      {formError && <p role="alert">{formError}</p>}
    </section>
  )
}
