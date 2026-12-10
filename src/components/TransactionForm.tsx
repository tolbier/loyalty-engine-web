import { useMutation } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { ApiError } from '../api/errors.ts'
import type { Movement, Program, Transaction, Wallet } from '../api/types.ts'
import { useIntentKey } from '../queries/useIntentKey.ts'
import { formatBalances } from './balances.ts'
import { describeError } from './describeError.ts'
import { formatNumber } from './numbers.ts'

type Move = (walletId: string, movement: Movement, idempotencyKey: string) => Promise<Transaction>

type Props = {
  wallets: Wallet[]
  /** The partner's programs, at least one; points move in one of their currencies. */
  programs: Program[]
  earnPoints: Move
  redeemPoints: Move
  onMoved: (transaction: Transaction) => void
}

type Action = 'earn' | 'redeem'
type Field = 'amount' | 'currency' | 'externalReference'
type FieldErrors = Partial<Record<Field, string>>
type Values = {
  walletId: string
  action: Action
  amount: string
  currency: string
  externalReference: string
}

const POSITIVE_INTEGER = /^[1-9]\d*$/

const FIELD_POINTERS: Record<string, Field> = {
  '/data/attributes/amount': 'amount',
  '/data/attributes/currency': 'currency',
  '/data/attributes/externalReference': 'externalReference',
}

const ACTIONS: Record<Action, { label: string; button: string; done: string }> = {
  earn: { label: 'Earn', button: 'Earn points', done: 'Earned' },
  redeem: { label: 'Redeem', button: 'Redeem points', done: 'Redeemed' },
}

/** The movement to send, or the errors that keep it from being sent. */
function movementFrom(values: Values): { move: Movement } | { errors: FieldErrors } {
  const amount = values.amount.trim()
  const currency = values.currency.trim()
  const errors: FieldErrors = {}
  if (!POSITIVE_INTEGER.test(amount)) errors.amount = 'Enter a positive whole number of points.'
  if (!currency) errors.currency = 'Currency is required.'
  if (Object.keys(errors).length > 0) return { errors }

  const externalReference = values.externalReference.trim()
  return { move: { currency, amount: Number(amount), ...(externalReference && { externalReference }) } }
}

/** Field errors of a 422 by source.pointer, or a message for the whole form. */
function apiErrorsFrom(error: unknown): { fields: FieldErrors } | { form: string } {
  if (error instanceof ApiError && error.status === 422) {
    if (error.errors.some((e) => e.code === 'insufficient_balance')) {
      return { form: 'The wallet does not have enough points.' }
    }
    const fields: FieldErrors = {}
    for (const e of error.errors) {
      const field = e.pointer ? FIELD_POINTERS[e.pointer] : undefined
      if (!field) return { form: `Could not move the points: ${e.detail ?? e.title}.` }
      fields[field] = e.code === 'unknown_currency' ? 'No program uses this currency.' : (e.detail ?? e.title)
    }
    return { fields }
  }
  return { form: `Could not move the points: ${describeError(error)}.` }
}

/**
 * Earns or redeems points in one of a member's wallets, in one of the
 * partner's programs. A submission and its retries share one idempotency key,
 * renewed once the intent is settled (D17).
 */
export function TransactionForm({ wallets, programs, earnPoints, redeemPoints, onMoved }: Props) {
  const [values, setValues] = useState<Values>(() => ({
    walletId: wallets[0]?.id ?? '',
    action: 'earn',
    amount: '',
    currency: programs[0]?.currency ?? '',
    externalReference: '',
  }))
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const intent = useIntentKey()
  const movement = useMutation({
    mutationFn: ({ action, walletId, move }: { action: Action; walletId: string; move: Movement }) =>
      (action === 'earn' ? earnPoints : redeemPoints)(walletId, move, intent.key),
    onSuccess: (transaction) => {
      intent.renew()
      setValues((v) => ({ ...v, amount: '', externalReference: '' }))
      onMoved(transaction)
    },
    onError: (error) => {
      const errors = apiErrorsFrom(error)
      if ('fields' in errors) setFieldErrors(errors.fields)
      else setFormError(errors.form)
    },
  })
  const pending = movement.isPending

  // Another movement is another intent, so it gets another key.
  function change(next: Partial<Values>) {
    setValues((v) => ({ ...v, ...next }))
    intent.renew()
    movement.reset()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return

    const checked = movementFrom(values)
    setFormError(null)
    movement.reset()
    if ('errors' in checked) {
      setFieldErrors(checked.errors)
      return
    }
    setFieldErrors({})
    movement.mutate({ action: values.action, walletId: values.walletId, move: checked.move })
  }

  const field = (name: Field, label: string, inputMode?: 'numeric') => {
    const error = fieldErrors[name]
    const errorId = `transaction-${name}-error`
    return (
      <p>
        <label htmlFor={`transaction-${name}`}>{label}</label>{' '}
        <input
          id={`transaction-${name}`}
          type="text"
          inputMode={inputMode}
          value={values[name]}
          onChange={(e) => change({ [name]: e.target.value })}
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

  const done = movement.data
  const sent = movement.variables

  return (
    <section aria-labelledby="transaction-heading">
      <h3 id="transaction-heading">Earn or redeem points</h3>
      <form onSubmit={submit} noValidate>
        {wallets.length > 1 && (
          <p>
            <label htmlFor="transaction-wallet">Wallet</label>{' '}
            <select
              id="transaction-wallet"
              value={values.walletId}
              onChange={(e) => change({ walletId: e.target.value })}
            >
              {wallets.map((wallet) => (
                <option key={wallet.id} value={wallet.id}>
                  {wallet.id}
                </option>
              ))}
            </select>
          </p>
        )}
        <fieldset>
          <legend>Action</legend>
          {(Object.keys(ACTIONS) as Action[]).map((action) => (
            <label key={action}>
              <input
                type="radio"
                name="transaction-action"
                checked={values.action === action}
                onChange={() => change({ action })}
              />{' '}
              {ACTIONS[action].label}
            </label>
          ))}
        </fieldset>
        {field('amount', 'Amount', 'numeric')}
        <p>
          <label htmlFor="transaction-currency">Program</label>{' '}
          <select
            id="transaction-currency"
            value={values.currency}
            onChange={(e) => change({ currency: e.target.value })}
            aria-invalid={fieldErrors.currency ? true : undefined}
            aria-describedby={fieldErrors.currency ? 'transaction-currency-error' : undefined}
          >
            {programs.map((program) => (
              <option key={program.id} value={program.currency}>
                {program.name} ({program.currency})
              </option>
            ))}
          </select>{' '}
          {fieldErrors.currency && (
            <span className="field-error" id="transaction-currency-error">
              {fieldErrors.currency}
            </span>
          )}
        </p>
        {field('externalReference', 'External reference (optional)')}
        <button type="submit" disabled={pending}>
          {pending ? 'Sending…' : ACTIONS[values.action].button}
        </button>
      </form>
      {formError && <p role="alert">{formError}</p>}
      {done && sent && (
        <p role="status">
          {ACTIONS[sent.action].done} {formatNumber(sent.move.amount)} {sent.move.currency}. Balance:{' '}
          {formatBalances(done.accounts)}.
        </p>
      )}
    </section>
  )
}
