import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router'
import { ApiError } from '../api/errors.ts'
import type { ApiKey } from '../api/types.ts'
import { apiBaseUrl } from '../config.ts'
import { usePartnerKeys } from '../queries/partnerScope.tsx'
import { describeError } from './describeError.ts'
import { TableScroll } from './TableScroll.tsx'
import { formatTime } from './time.ts'

type Props = {
  listApiKeys: () => Promise<ApiKey[]>
  revokeApiKey: (id: string) => Promise<ApiKey>
  archiveApiKey: (id: string) => Promise<void>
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
 * secrets, with the revocation of a key after a confirmation, the deletion
 * for good of the revoked keys the user marks, after another, and links to
 * create one on its own page, `NewApiKey`, to `ApiKeysHelp`, how to call
 * the API with any key, and to the partner API's reference and OpenAPI
 * document, which the API serves.
 */
export function ApiKeys({ listApiKeys, revokeApiKey, archiveApiKey }: Props) {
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
  /** Reloads the keys after a revocation or a deletion. */
  onChanged: () => void
}

/**
 * The keys, newest last, each active one with its revocation. Revoked keys
 * stay hidden until the user asks to show them, each then with a mark, and
 * the marked ones are deleted for good after a confirmation (API step 8.17).
 */
function ApiKeyTable({ apiKeys, revokeApiKey, archiveApiKey, onChanged }: ApiKeyTableProps) {
  const [confirming, setConfirming] = useState<string | null>(null)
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

/** The set without the id, as a new set, so React sees the change. */
function without(ids: ReadonlySet<string>, id: string): ReadonlySet<string> {
  const rest = new Set(ids)
  rest.delete(id)
  return rest
}
