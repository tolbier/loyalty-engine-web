import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { ApiError, NetworkError } from '../api/errors.ts'
import type { ApiKey } from '../api/types.ts'
import { renderWithQueries } from '../test/renderWithQueries.tsx'
import { ApiKeys } from './ApiKeys.tsx'

const shop: ApiKey = {
  id: 'k-1',
  name: 'Shop',
  prefix: 'le_live_abc',
  insertedAt: '2026-12-05T10:00:00Z',
  lastUsedAt: '2026-12-05T11:30:00Z',
  revokedAt: null,
}

const till: ApiKey = { ...shop, id: 'k-2', name: 'Till', prefix: 'le_live_def', lastUsedAt: null }

function setup({
  listApiKeys = () => Promise.resolve([shop]),
  revokeApiKey = (id: string) => Promise.resolve({ ...shop, id, revokedAt: '2026-12-05T12:00:00Z' }),
  archiveApiKey = () => Promise.resolve(),
}: {
  listApiKeys?: () => Promise<ApiKey[]>
  revokeApiKey?: (id: string) => Promise<ApiKey>
  archiveApiKey?: (id: string) => Promise<void>
} = {}) {
  const user = userEvent.setup()
  const list = vi.fn(listApiKeys)
  const revoke = vi.fn(revokeApiKey)
  const archive = vi.fn(archiveApiKey)
  const { client } = renderWithQueries(
    <MemoryRouter initialEntries={['/api-keys']}>
      <Routes>
        <Route
          path="/api-keys"
          element={<ApiKeys listApiKeys={list} revokeApiKey={revoke} archiveApiKey={archive} />}
        />
        <Route path="/api-keys/new" element={<p>The new key page</p>} />
        <Route path="/api-keys/help" element={<p>The help page</p>} />
      </Routes>
    </MemoryRouter>,
  )
  return { user, list, revoke, archive, client }
}

const keysTable = () => screen.findByRole('table', { name: 'API keys' })

describe('ApiKeys', () => {
  it("links to the partner API's reference and its OpenAPI document, in a new tab", async () => {
    setup()
    await keysTable()

    const reference = screen.getByRole('link', { name: 'API reference' })
    expect(reference).toHaveAttribute('href', 'http://api.test/api/docs')
    expect(reference).toHaveAttribute('target', '_blank')
    expect(reference).toHaveAttribute('rel', 'noreferrer')
    expect(screen.getByRole('link', { name: 'OpenAPI document' })).toHaveAttribute(
      'href',
      'http://api.test/api/openapi',
    )
  })

  it('opens the help on calling the API, with no key needed', async () => {
    const { user } = setup()
    await keysTable()

    await user.click(screen.getByRole('link', { name: 'How to call the API' }))

    expect(await screen.findByText('The help page')).toBeInTheDocument()
  })

  it('opens the creation of a key on its own page, above the keys', async () => {
    const { user } = setup()
    const table = await keysTable()

    const create = screen.getByRole('link', { name: 'Create key' })
    expect(create.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    await user.click(create)

    expect(await screen.findByText('The new key page')).toBeInTheDocument()
  })

  it("lists the partner's active keys with their prefix and last use, without secrets", async () => {
    setup({ listApiKeys: () => Promise.resolve([shop, till]) })

    const table = await keysTable()
    const [shopRow, tillRow] = within(table).getAllByRole('row').slice(1)
    expect(shopRow).toHaveTextContent('Shop')
    expect(shopRow).toHaveTextContent('le_live_abc…')
    expect(shopRow).toHaveTextContent('Active')
    expect(tillRow).toHaveTextContent('Never')
  })

  it('hides revoked keys until asked to show them', async () => {
    const { user } = setup({
      listApiKeys: () => Promise.resolve([shop, { ...till, revokedAt: '2026-12-05T12:00:00Z' }]),
    })

    const table = await keysTable()
    expect(within(table).getAllByRole('row')).toHaveLength(2)
    expect(screen.getByLabelText('Show revoked (1)')).not.toBeChecked()

    await user.click(screen.getByLabelText('Show revoked (1)'))

    const tillRow = within(table).getAllByRole('row')[2]
    expect(tillRow).toHaveTextContent('Revoked')
    expect(within(tillRow!).queryByRole('button', { name: /Revoke/ })).not.toBeInTheDocument()
  })

  it('says every key is revoked while they are hidden', async () => {
    setup({ listApiKeys: () => Promise.resolve([{ ...shop, revokedAt: '2026-12-05T12:00:00Z' }]) })

    expect(await screen.findByText('No active API keys.')).toBeInTheDocument()
    expect(screen.getByLabelText('Show revoked (1)')).toBeInTheDocument()
  })

  it('says so when the partner has no keys', async () => {
    setup({ listApiKeys: () => Promise.resolve([]) })

    expect(await screen.findByText('No API keys yet.')).toBeInTheDocument()
  })

  it('revokes a key after confirming, and reloads the list', async () => {
    const { user, revoke, list } = setup()
    const table = await keysTable()

    await user.click(within(table).getByRole('button', { name: 'Revoke Shop' }))
    expect(revoke).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Yes, revoke Shop' }))

    expect(revoke).toHaveBeenCalledWith('k-1')
    await vi.waitFor(() => expect(list).toHaveBeenCalledTimes(2))
  })

  it('keeps the key when the revocation is cancelled', async () => {
    const { user, revoke } = setup()
    const table = await keysTable()

    await user.click(within(table).getByRole('button', { name: 'Revoke Shop' }))
    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(revoke).not.toHaveBeenCalled()
    expect(within(table).getByRole('button', { name: 'Revoke Shop' })).toBeInTheDocument()
  })

  it('tells a user of no partner that only partner users manage keys', async () => {
    setup({
      listApiKeys: () =>
        Promise.reject(
          new ApiError(403, [{ status: 403, code: 'partner_user_required', title: 'Forbidden' }]),
        ),
    })

    expect(await screen.findByRole('alert')).toHaveTextContent("Only a partner's users manage its API keys.")
  })

  it('says so when the keys cannot be loaded', async () => {
    setup({ listApiKeys: () => Promise.reject(new NetworkError()) })

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not load the API keys: the API could not be reached.',
    )
  })

  it('marks the revocation as dangerous', async () => {
    const { user } = setup()
    const table = await keysTable()

    await user.click(within(table).getByRole('button', { name: 'Revoke Shop' }))
    expect(screen.getByRole('button', { name: 'Yes, revoke Shop' })).toHaveClass('button--danger')
  })

  it('marks revoked keys and deletes them for good after confirming, then reloads the list', async () => {
    const revoked = { revokedAt: '2026-12-05T12:00:00Z' }
    const { user, archive, list } = setup({
      listApiKeys: () =>
        Promise.resolve([shop, { ...till, ...revoked }, { ...till, id: 'k-3', name: 'Old', ...revoked }]),
    })
    await keysTable()
    await user.click(screen.getByLabelText('Show revoked (2)'))

    expect(screen.queryByLabelText('Mark Shop for deletion')).not.toBeInTheDocument()
    const deleteMarked = screen.getByRole('button', { name: 'Delete marked for good' })
    expect(deleteMarked).toBeDisabled()

    await user.click(screen.getByLabelText('Mark Till for deletion'))
    await user.click(screen.getByLabelText('Mark Old for deletion'))
    await user.click(deleteMarked)
    expect(archive).not.toHaveBeenCalled()

    const confirm = screen.getByRole('button', { name: 'Yes, delete 2 keys for good' })
    expect(confirm).toHaveClass('button--danger')
    await user.click(confirm)

    expect(archive.mock.calls.map(([id]) => id)).toEqual(['k-2', 'k-3'])
    await waitFor(() => expect(list).toHaveBeenCalledTimes(2))
  })

  it('keeps the marked keys when the deletion is cancelled', async () => {
    const { user, archive } = setup({
      listApiKeys: () => Promise.resolve([{ ...till, revokedAt: '2026-12-05T12:00:00Z' }]),
    })
    await keysTable().catch(() => undefined)
    await user.click(await screen.findByLabelText('Show revoked (1)'))

    await user.click(screen.getByLabelText('Mark Till for deletion'))
    await user.click(screen.getByRole('button', { name: 'Delete marked for good' }))
    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(archive).not.toHaveBeenCalled()
    expect(screen.getByLabelText('Mark Till for deletion')).toBeChecked()
  })
})
