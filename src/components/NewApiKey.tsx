import { useMutation, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { ApiError } from '../api/errors.ts'
import type { ApiKey, CreatedApiKey } from '../api/types.ts'
import { usePartnerKeys } from '../queries/partnerScope.tsx'
import { ApiKeyExamples } from './ApiKeyExamples.tsx'
import { allowedIpsErrorFrom, parseAllowedIps } from './allowedIps.ts'
import { describeError } from './describeError.ts'
import { OneTimeSecret } from './OneTimeSecret.tsx'

type Props = {
  createApiKey: (name: string, allowedIps: string[]) => Promise<CreatedApiKey>
}

// Mirrors the API's rule for a quicker answer; the API still decides.
const MAX_NAME_LENGTH = 100

/** A name error of a 422 on /data/attributes/name, or null when it is another failure. */
function nameErrorFrom(error: unknown): string | null {
  if (!(error instanceof ApiError) || error.status !== 422) return null
  const onName = error.errors.find((e) => e.pointer === '/data/attributes/name')
  return onName ? (onName.detail ?? onName.title) : null
}

/**
 * The creation of a partner's API key on its own page (API D47): a form, then
 * the new key's secret, shown only once, with curl examples of the partner's
 * API, until the user says it is stored, which goes back to the keys.
 */
export function NewApiKey({ createApiKey }: Props) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const cacheKeys = usePartnerKeys()
  // The new key with its secret, in this page's state only: the mutation
  // keeps the key without it, so no cache holds it.
  const [shown, setShown] = useState<CreatedApiKey | null>(null)
  const backToKeys = () => navigate('..', { relative: 'path' })

  return (
    <section aria-labelledby="new-api-key-heading">
      <h2 id="new-api-key-heading">Create an API key</h2>
      {shown ? (
        <>
          <OneTimeSecret label={`Key ${shown.name}`} secret={shown.key} onStored={backToKeys} />
          <ApiKeyExamples secret={shown.key} />
        </>
      ) : (
        <>
          <NewApiKeyForm
            createApiKey={createApiKey}
            onCreated={(created) => {
              setShown(created)
              void queryClient.invalidateQueries({ queryKey: cacheKeys.apiKeys })
            }}
          />
          <p>
            <Link to=".." relative="path">
              Back to API keys
            </Link>
          </p>
        </>
      )}
    </section>
  )
}

type FormProps = Props & { onCreated: (created: CreatedApiKey) => void }

/**
 * The new key's name, checked here first and then by the API, and the
 * optional address ranges it is accepted from (API step 11.3), which only the
 * API checks.
 */
function NewApiKeyForm({ createApiKey, onCreated }: FormProps) {
  const [name, setName] = useState('')
  const [allowedIps, setAllowedIps] = useState('')
  const [nameError, setNameError] = useState<string | null>(null)
  const [allowedIpsError, setAllowedIpsError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const creation = useMutation({
    mutationFn: async ({ name, allowedIps }: { name: string; allowedIps: string[] }): Promise<ApiKey> => {
      const created = await createApiKey(name, allowedIps)
      onCreated(created)
      const { key: _secret, ...apiKey } = created
      return apiKey
    },
    onError: (error) => {
      const onName = nameErrorFrom(error)
      const onRanges = allowedIpsErrorFrom(error)
      if (onName) setNameError(onName)
      if (onRanges) setAllowedIpsError(onRanges)
      if (!onName && !onRanges) setFormError(`Could not create the key: ${describeError(error)}.`)
    },
  })
  const pending = creation.isPending

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return

    const trimmed = name.trim()
    setFormError(null)
    if (!trimmed) return setNameError('Name is required.')
    if ([...trimmed].length > MAX_NAME_LENGTH)
      return setNameError(`Name must be at most ${MAX_NAME_LENGTH} characters.`)
    setNameError(null)
    setAllowedIpsError(null)
    creation.mutate({ name: trimmed, allowedIps: parseAllowedIps(allowedIps) })
  }

  return (
    <>
      <form onSubmit={submit} noValidate>
        <p>
          <label htmlFor="api-key-name">Name</label>{' '}
          <input
            id="api-key-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-invalid={nameError ? true : undefined}
            aria-describedby={nameError ? 'api-key-name-error' : undefined}
          />{' '}
          {nameError && (
            <span className="field-error" id="api-key-name-error">
              {nameError}
            </span>
          )}
        </p>
        <p>
          <label htmlFor="api-key-allowed-ips">Allowed addresses</label>{' '}
          <textarea
            id="api-key-allowed-ips"
            rows={3}
            value={allowedIps}
            onChange={(e) => setAllowedIps(e.target.value)}
            aria-invalid={allowedIpsError ? true : undefined}
            aria-describedby={allowedIpsError ? 'api-key-allowed-ips-error' : 'api-key-allowed-ips-hint'}
          />{' '}
          {allowedIpsError ? (
            <span className="field-error" id="api-key-allowed-ips-error">
              {allowedIpsError}
            </span>
          ) : (
            <span className="field-hint" id="api-key-allowed-ips-hint">
              Optional: IPv4 or IPv6 addresses or CIDR ranges, such as 203.0.113.0/24. Empty accepts the key
              from any address.
            </span>
          )}
        </p>
        <button type="submit" disabled={pending}>
          {pending ? 'Creating…' : 'Create key'}
        </button>
      </form>
      {formError && <p role="alert">{formError}</p>}
    </>
  )
}
