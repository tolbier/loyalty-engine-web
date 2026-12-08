import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { ApiError } from '../api/errors.ts'
import type { ApiKey, CreatedApiKey } from '../api/types.ts'
import { usePartnerKeys } from '../queries/partnerScope.tsx'
import { ApiKeyExamples } from './ApiKeyExamples.tsx'
import { describeError } from './describeError.ts'
import { OneTimeSecret } from './OneTimeSecret.tsx'
import { PageLayout } from './PageLayout.tsx'
import { TableScroll } from './TableScroll.tsx'
import { formatTime } from './time.ts'

type Props = {
  listApiKeys: () => Promise<ApiKey[]>
  createApiKey: (name: string) => Promise<CreatedApiKey>
  revokeApiKey: (id: string) => Promise<ApiKey>
}

// Mirrors the API's rule for a quicker answer; the API still decides.
const MAX_NAME_LENGTH = 100

/** Why the keys could not be loaded, saying so plainly for a user of no partner. */
function loadError(error: unknown): string {
  if (error instanceof ApiError && error.errors.some((e) => e.code === 'partner_user_required')) {
    return "Only a partner's users manage its API keys."
  }
  return `Could not load the API keys: ${describeError(error)}.`
}

/** A name error of a 422 on /data/attributes/name, or null when it is another failure. */
function nameErrorFrom(error: unknown): string | null {
  if (!(error instanceof ApiError) || error.status !== 422) return null
  const onName = error.errors.find((e) => e.pointer === '/data/attributes/name')
  return onName ? (onName.detail ?? onName.title) : null
}

/**
 * The partner's API keys, for its systems (API D47): the list, without
 * secrets, a form that creates a key, whose secret shows only once above the
 * list, with curl examples of the partner's API, and the revocation of a key
 * after a confirmation.
 */
export function ApiKeys({ listApiKeys, createApiKey, revokeApiKey }: Props) {
  const queryClient = useQueryClient()
  const cacheKeys = usePartnerKeys()
  const apiKeys = useQuery({ queryKey: cacheKeys.apiKeys, queryFn: listApiKeys })
  const refresh = () => queryClient.invalidateQueries({ queryKey: cacheKeys.apiKeys })
  // A new key with its secret, until the user says it is stored; never cached.
  const [shown, setShown] = useState<CreatedApiKey | null>(null)

  return (
    <section aria-labelledby="api-keys-heading">
      <h2 id="api-keys-heading">API keys</h2>
      <p>Your systems send a key in Authorization: Bearer to act for your partner.</p>
      {apiKeys.isPending && <p>Loading API keys…</p>}
      {apiKeys.isError && <p role="alert">{loadError(apiKeys.error)}</p>}
      {apiKeys.isSuccess && (
        <PageLayout side={<NewApiKey createApiKey={createApiKey} onSecret={setShown} onCreated={refresh} />}>
          {shown && (
            <div className="new-api-key">
              <OneTimeSecret label={`Key ${shown.name}`} secret={shown.key} onStored={() => setShown(null)} />
              <ApiKeyExamples secret={shown.key} />
            </div>
          )}
          <ApiKeyTable apiKeys={apiKeys.data} revokeApiKey={revokeApiKey} onRevoked={refresh} />
        </PageLayout>
      )}
    </section>
  )
}

type NewApiKeyProps = {
  createApiKey: Props['createApiKey']
  /** Shows a created key with its secret, or nothing while another is created. */
  onSecret: (created: CreatedApiKey | null) => void
  onCreated: () => void
}

/** Creates a key and hands its secret to the page, to show above the keys. */
function NewApiKey({ createApiKey, onSecret, onCreated }: NewApiKeyProps) {
  const [name, setName] = useState('')
  const [nameError, setNameError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const creation = useMutation({
    // The secret goes to the page's state only: the mutation keeps the key
    // without it, so no cache holds it.
    mutationFn: async (name: string): Promise<ApiKey> => {
      const created = await createApiKey(name)
      onSecret(created)
      const { key: _secret, ...apiKey } = created
      return apiKey
    },
    onSuccess: () => {
      setName('')
      onCreated()
    },
    onError: (error) => {
      const onName = nameErrorFrom(error)
      if (onName) setNameError(onName)
      else setFormError(`Could not create the key: ${describeError(error)}.`)
    },
  })
  const pending = creation.isPending

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return

    const trimmed = name.trim()
    setFormError(null)
    onSecret(null)
    if (!trimmed) return setNameError('Name is required.')
    if ([...trimmed].length > MAX_NAME_LENGTH)
      return setNameError(`Name must be at most ${MAX_NAME_LENGTH} characters.`)
    setNameError(null)
    creation.mutate(trimmed)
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
        <button type="submit" disabled={pending}>
          {pending ? 'Creating…' : 'Create key'}
        </button>
      </form>
      {formError && <p role="alert">{formError}</p>}
    </>
  )
}

type ApiKeyTableProps = {
  apiKeys: ApiKey[]
  revokeApiKey: Props['revokeApiKey']
  onRevoked: () => void
}

/**
 * The keys, newest last, each active one with its revocation. Revoked keys
 * stay hidden until the user asks to show them.
 */
function ApiKeyTable({ apiKeys, revokeApiKey, onRevoked }: ApiKeyTableProps) {
  const [confirming, setConfirming] = useState<string | null>(null)
  const [showRevoked, setShowRevoked] = useState(false)
  const revocation = useMutation({
    mutationFn: (id: string) => revokeApiKey(id),
    onSettled: () => setConfirming(null),
    onSuccess: onRevoked,
  })

  if (apiKeys.length === 0) return <p className="empty-state">No API keys yet.</p>

  const revokedCount = apiKeys.filter((apiKey) => apiKey.revokedAt).length
  const shown = showRevoked ? apiKeys : apiKeys.filter((apiKey) => !apiKey.revokedAt)

  return (
    <>
      {revokedCount > 0 && (
        <p>
          <label>
            <input type="checkbox" checked={showRevoked} onChange={(e) => setShowRevoked(e.target.checked)} />{' '}
            Show revoked ({revokedCount})
          </label>
        </p>
      )}
      {shown.length === 0 ? (
        <p className="empty-state">No active API keys.</p>
      ) : (
        <TableScroll label="API keys">
          <table aria-label="API keys">
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Key</th>
                <th scope="col">Created</th>
                <th scope="col">Last used</th>
                <th scope="col">Status</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((apiKey) => (
                <tr key={apiKey.id}>
                  <td>{apiKey.name}</td>
                  <td>
                    <code>{apiKey.prefix}…</code>
                  </td>
                  <td>{formatTime(apiKey.insertedAt)}</td>
                  <td>{apiKey.lastUsedAt ? formatTime(apiKey.lastUsedAt) : 'Never'}</td>
                  <td>{apiKey.revokedAt ? `Revoked ${formatTime(apiKey.revokedAt)}` : 'Active'}</td>
                  <td>
                    {!apiKey.revokedAt && confirming !== apiKey.id && (
                      <button
                        type="button"
                        aria-label={`Revoke ${apiKey.name}`}
                        onClick={() => setConfirming(apiKey.id)}
                      >
                        Revoke
                      </button>
                    )}
                    {confirming === apiKey.id && (
                      <>
                        <button
                          type="button"
                          className="button--danger"
                          disabled={revocation.isPending}
                          onClick={() => revocation.mutate(apiKey.id)}
                        >
                          Yes, revoke {apiKey.name}
                        </button>{' '}
                        <button type="button" onClick={() => setConfirming(null)}>
                          Cancel
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      )}
      {revocation.isError && <p role="alert">Could not revoke the key: {describeError(revocation.error)}.</p>}
    </>
  )
}
