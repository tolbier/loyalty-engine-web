import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { Link } from 'react-router'
import { ApiError } from '../api/errors.ts'
import type { ApiKey } from '../api/types.ts'
import { apiBaseUrl } from '../config.ts'
import { usePartnerKeys } from '../queries/partnerScope.tsx'
import { ALLOWED_IPS_HINT, allowedIpsErrorFrom, describeAllowedIps, parseAllowedIps } from './allowedIps.ts'
import { describeError } from './describeError.ts'
import { TableScroll } from './TableScroll.tsx'
import { formatTime } from './time.ts'

type Props = {
  listApiKeys: () => Promise<ApiKey[]>
  revokeApiKey: (id: string) => Promise<ApiKey>
  archiveApiKey: (id: string) => Promise<void>
  setApiKeyAllowedIps: (id: string, allowedIps: string[]) => Promise<ApiKey>
}

/** Why the keys could not be loaded, saying so plainly for a user of no partner. */
function loadError(error: unknown): string {
  if (error instanceof ApiError && error.errors.some((e) => e.code === 'partner_user_required')) {
    return "Only a partner's users manage its API keys."
  }
  return `Could not load the API keys: ${describeError(error)}.`
}

/**
 * The partner's API keys, for its systems (API D47): the list, without
 * secrets, with the addresses each active key is accepted from, which the
 * user may change (API step 11.3), the revocation of a key after a
 * confirmation, the deletion for good of the revoked keys the user marks,
 * after another, and links to
 * create one on its own page, `NewApiKey`, to `ApiKeysHelp`, how to call
 * the API with any key, and to the partner API's reference and OpenAPI
 * document, which the API serves.
 */
export function ApiKeys({ listApiKeys, revokeApiKey, archiveApiKey, setApiKeyAllowedIps }: Props) {
  const queryClient = useQueryClient()
  const cacheKeys = usePartnerKeys()
  const apiKeys = useQuery({ queryKey: cacheKeys.apiKeys, queryFn: listApiKeys })
  const refresh = () => queryClient.invalidateQueries({ queryKey: cacheKeys.apiKeys })

  return (
    <section aria-labelledby="api-keys-heading">
      <h2 id="api-keys-heading">API keys</h2>
      <p>Your systems send a key in Authorization: Bearer to act for your partner.</p>
      <p>
        <Link to="new">Create key</Link> · <Link to="help">How to call the API</Link> ·{' '}
        <a href={`${apiBaseUrl}/api/docs`} target="_blank" rel="noreferrer">
          API reference
        </a>{' '}
        ·{' '}
        <a href={`${apiBaseUrl}/api/openapi`} target="_blank" rel="noreferrer">
          OpenAPI document
        </a>
      </p>
      {apiKeys.isPending && <p>Loading API keys…</p>}
      {apiKeys.isError && <p role="alert">{loadError(apiKeys.error)}</p>}
      {apiKeys.isSuccess && (
        <ApiKeyTable
          apiKeys={apiKeys.data}
          revokeApiKey={revokeApiKey}
          archiveApiKey={archiveApiKey}
          setApiKeyAllowedIps={setApiKeyAllowedIps}
          onChanged={refresh}
        />
      )}
    </section>
  )
}

type ApiKeyTableProps = {
  apiKeys: ApiKey[]
  revokeApiKey: Props['revokeApiKey']
  archiveApiKey: Props['archiveApiKey']
  setApiKeyAllowedIps: Props['setApiKeyAllowedIps']
  /** Reloads the keys after a revocation, a deletion, or a change of addresses. */
  onChanged: () => void
}

/**
 * The keys, newest last, each active one with its revocation. Revoked keys
 * stay hidden until the user asks to show them, each then with a mark, and
 * the marked ones are deleted for good after a confirmation (API step 8.17).
 */
function ApiKeyTable({
  apiKeys,
  revokeApiKey,
  archiveApiKey,
  setApiKeyAllowedIps,
  onChanged,
}: ApiKeyTableProps) {
  const [confirming, setConfirming] = useState<string | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
  const [showRevoked, setShowRevoked] = useState(false)
  const [marked, setMarked] = useState<ReadonlySet<string>>(new Set())
  const [confirmingDeletion, setConfirmingDeletion] = useState(false)
  const revocation = useMutation({
    mutationFn: (id: string) => revokeApiKey(id),
    onSettled: () => setConfirming(null),
    onSuccess: onChanged,
  })
  const deletion = useMutation({
    // One at a time, so a failure leaves the rest marked and says which.
    mutationFn: async (ids: string[]) => {
      for (const id of ids) {
        await archiveApiKey(id)
        setMarked((current) => without(current, id))
      }
    },
    onSettled: () => {
      setConfirmingDeletion(false)
      onChanged()
    },
  })
  const toggleMark = (id: string) =>
    setMarked((current) => (current.has(id) ? without(current, id) : new Set(current).add(id)))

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
          </label>{' '}
          {showRevoked && !confirmingDeletion && (
            <button type="button" disabled={marked.size === 0} onClick={() => setConfirmingDeletion(true)}>
              Delete marked for good
            </button>
          )}
          {showRevoked && confirmingDeletion && (
            <>
              <button
                type="button"
                className="button--danger"
                disabled={deletion.isPending}
                onClick={() => deletion.mutate([...marked])}
              >
                Yes, delete {marked.size} {marked.size === 1 ? 'key' : 'keys'} for good
              </button>{' '}
              <button type="button" onClick={() => setConfirmingDeletion(false)}>
                Cancel
              </button>
            </>
          )}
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
                <th scope="col">Addresses</th>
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
                  <td className="wrap">
                    {editing === apiKey.id ? (
                      <AllowedIpsEditor
                        apiKey={apiKey}
                        setApiKeyAllowedIps={setApiKeyAllowedIps}
                        onDone={() => setEditing(null)}
                        onChanged={onChanged}
                      />
                    ) : (
                      <>
                        {describeAllowedIps(apiKey.allowedIps)}
                        {!apiKey.revokedAt && (
                          <>
                            {' '}
                            <button
                              type="button"
                              aria-label={`Edit addresses of ${apiKey.name}`}
                              onClick={() => setEditing(apiKey.id)}
                            >
                              Edit
                            </button>
                          </>
                        )}
                      </>
                    )}
                  </td>
                  <td>{apiKey.revokedAt ? `Revoked ${formatTime(apiKey.revokedAt)}` : 'Active'}</td>
                  <td>
                    {apiKey.revokedAt && (
                      <label>
                        <input
                          type="checkbox"
                          aria-label={`Mark ${apiKey.name} for deletion`}
                          checked={marked.has(apiKey.id)}
                          onChange={() => toggleMark(apiKey.id)}
                        />{' '}
                        Mark
                      </label>
                    )}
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
      {deletion.isError && (
        <p role="alert">Could not delete the marked keys: {describeError(deletion.error)}.</p>
      )}
    </>
  )
}

type AllowedIpsEditorProps = {
  apiKey: ApiKey
  setApiKeyAllowedIps: Props['setApiKeyAllowedIps']
  /** Closes the editor, saved or cancelled. */
  onDone: () => void
  onChanged: () => void
}

/**
 * Replaces an active key's address ranges, one per line or separated by
 * commas; an empty field accepts the key from any address. The API checks each
 * range, and a key revoked meanwhile can no longer be changed.
 */
function AllowedIpsEditor({ apiKey, setApiKeyAllowedIps, onDone, onChanged }: AllowedIpsEditorProps) {
  const [text, setText] = useState(apiKey.allowedIps.join('\n'))
  const [fieldError, setFieldError] = useState<string | null>(null)
  const save = useMutation({
    mutationFn: (allowedIps: string[]) => setApiKeyAllowedIps(apiKey.id, allowedIps),
    onSuccess: () => {
      onDone()
      onChanged()
    },
    onError: (error) => setFieldError(allowedIpsErrorFrom(error)),
  })
  const fieldId = `api-key-${apiKey.id}-allowed-ips`

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (save.isPending) return
    setFieldError(null)
    save.mutate(parseAllowedIps(text))
  }

  return (
    <form onSubmit={submit} noValidate>
      <textarea
        id={fieldId}
        aria-label={`Addresses of ${apiKey.name}`}
        rows={3}
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-invalid={fieldError ? true : undefined}
        aria-describedby={fieldError ? `${fieldId}-error` : `${fieldId}-hint`}
      />
      {fieldError ? (
        <span className="field-error" id={`${fieldId}-error`}>
          {fieldError}
        </span>
      ) : (
        <span className="field-hint" id={`${fieldId}-hint`}>
          {ALLOWED_IPS_HINT}
        </span>
      )}
      <p>
        <button type="submit" disabled={save.isPending}>
          Save addresses
        </button>{' '}
        <button type="button" onClick={onDone}>
          Cancel
        </button>
      </p>
      {save.isError && !fieldError && <p role="alert">{saveError(save.error)}</p>}
    </form>
  )
}

function saveError(error: unknown): string {
  if (error instanceof ApiError && error.errors.some((e) => e.code === 'api_key_revoked')) {
    return 'Could not change the addresses: the key was revoked meanwhile.'
  }
  return `Could not change the addresses: ${describeError(error)}.`
}

/** The set without the id, as a new set, so React sees the change. */
function without(ids: ReadonlySet<string>, id: string): ReadonlySet<string> {
  const rest = new Set(ids)
  rest.delete(id)
  return rest
}
