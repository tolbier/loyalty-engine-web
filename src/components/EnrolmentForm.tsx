import { useMutation } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { ApiError } from '../api/errors.ts'
import type { Member, NewEnrolment } from '../api/types.ts'
import { describeError } from './describeError.ts'

type Props = {
  enrolMember: (member: NewEnrolment) => Promise<Member>
  onCreated: (member: Member) => void
  onView: (memberId: string) => void
}

type Field = keyof NewEnrolment
type FieldErrors = Partial<Record<Field, string>>

// Mirrors the API's rules for a quicker answer; the API still decides.
const MAX_LENGTH = 100
const MAX_NAME_LENGTH = MAX_LENGTH
const EMAIL_FORMAT = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const EMPTY: NewEnrolment = { customerReference: '', name: '', email: '' }

function checkLocally({ customerReference, name, email }: NewEnrolment): FieldErrors {
  const errors: FieldErrors = {}
  if (!customerReference) errors.customerReference = 'Customer reference is required.'
  else if ([...customerReference].length > MAX_LENGTH)
    errors.customerReference = `Customer reference must be at most ${MAX_LENGTH} characters.`
  if (!name) errors.name = 'Name is required.'
  else if ([...name].length > MAX_NAME_LENGTH)
    errors.name = `Name must be at most ${MAX_NAME_LENGTH} characters.`
  if (!email) errors.email = 'Email is required.'
  else if (!EMAIL_FORMAT.test(email)) errors.email = 'Email is not valid.'
  return errors
}

const FIELD_POINTERS: Record<string, Field> = {
  '/data/attributes/customerReference': 'customerReference',
  '/data/attributes/name': 'name',
  '/data/attributes/email': 'email',
}

const TAKEN: Record<Field, string> = {
  customerReference: 'This customer reference is already used.',
  name: 'This name is already used.',
  email: 'This customer is already enrolled.',
}

/** Field errors from a 422, by source.pointer; null when the error is not one. */
function fieldErrorsFrom(error: unknown): FieldErrors | null {
  if (!(error instanceof ApiError) || error.status !== 422) return null
  const errors: FieldErrors = {}
  for (const e of error.errors) {
    const field = e.pointer ? FIELD_POINTERS[e.pointer] : undefined
    if (!field) return null
    errors[field] = e.code === 'taken' ? TAKEN[field] : (e.detail ?? e.title)
  }
  return errors
}

/**
 * Enrols a customer of the partner, linked to the member with the same email
 * or to a new one (API D46); reports it only after the API confirms it.
 */
export function EnrolmentForm({ enrolMember, onCreated, onView }: Props) {
  const [values, setValues] = useState<NewEnrolment>(EMPTY)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const creation = useMutation({
    mutationFn: (member: NewEnrolment) => enrolMember(member),
    onSuccess: (confirmed) => {
      setValues(EMPTY)
      onCreated(confirmed)
    },
    onError: (error) => {
      const serverErrors = fieldErrorsFrom(error)
      if (serverErrors) setFieldErrors(serverErrors)
      else setFormError(`Could not enrol the customer: ${describeError(error)}.`)
    },
  })
  const pending = creation.isPending
  const created = creation.data

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return

    const member = {
      customerReference: values.customerReference.trim(),
      name: values.name.trim(),
      email: values.email.trim(),
    }
    const localErrors = checkLocally(member)
    setFieldErrors(localErrors)
    setFormError(null)
    creation.reset()
    if (Object.keys(localErrors).length > 0) return

    creation.mutate(member)
  }

  const field = (name: Field, label: string, type: string) => {
    const error = fieldErrors[name]
    const errorId = `member-${name}-error`
    return (
      <p>
        <label htmlFor={`member-${name}`}>{label}</label>{' '}
        <input
          id={`member-${name}`}
          type={type}
          value={values[name]}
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
    <section aria-labelledby="new-member-heading">
      <h2 id="new-member-heading">Enrol a customer</h2>
      <form onSubmit={submit} noValidate>
        {field('customerReference', 'Customer reference', 'text')}
        {field('name', 'Name', 'text')}
        {field('email', 'Email', 'email')}
        <button type="submit" disabled={pending}>
          {pending ? 'Enrolling…' : 'Enrol customer'}
        </button>
      </form>
      {formError && <p role="alert">{formError}</p>}
      {created && (
        <p role="status">
          {created.name} was enrolled.{' '}
          <button type="button" onClick={() => onView(created.id)}>
            View {created.name}
          </button>
        </p>
      )}
    </section>
  )
}
