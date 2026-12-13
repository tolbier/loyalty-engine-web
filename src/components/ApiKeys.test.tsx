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
  allowedIps: [],
}

const till: ApiKey = { ...shop, id: 'k-2', name: 'Till', prefix: 'le_live_def', lastUsedAt: null }

function setup({
  listApiKeys = () => Promise.resolve([shop]),
  revokeApiKey = (id: string) => Promise.resolve({ ...shop, id, revokedAt: '2026-12-05T12:00:00Z' }),
  archiveApiKey = () => Promise.resolve(),
  setApiKeyAllowedIps = (id: string, allowedIps: string[]) => Promise.resolve({ ...shop, id, allowedIps }),
}: {
  listApiKeys?: () => Promise<ApiKey[]>
  revokeApiKey?: (id: string) => Promise<ApiKey>
  archiveApiKey?: (id: string) => Promise<void>
  setApiKeyAllowedIps?: (id: string, allowedIps: string[]) => Promise<ApiKey>
} = {}) {
  const user = userEvent.setup()
  const list = vi.fn(listApiKeys)
  const revoke = vi.fn(revokeApiKey)
  const archive = vi.fn(archiveApiKey)
  const setAllowedIps = vi.fn(setApiKeyAllowedIps)
  const { client } = renderWithQueries(
    <MemoryRouter initialEntries={['/api-keys']}>
      <Routes>
        <Route
          path="/api-keys"
          element={
            <ApiKeys
              listApiKeys={list}
              revokeApiKey={revoke}
              archiveApiKey={archive}
              setApiKeyAllowedIps={setAllowedIps}
            />
          }
        />
        <Route path="/api-keys/new" element={<p>The new key page</p>} />
        <Route path="/api-keys/help" element={<p>The help page</p>} />
      </Routes>
    </MemoryRouter>,
  )
  return { user, list, revoke, archive, setAllowedIps, client }
}

const keysTable = () => screen.findByRole('table', { name: 'API keys' })

describe('ApiKeys', () => {
  it('[FE_5_5] says so when the partner has no keys', async () => {
    setup({ listApiKeys: () => Promise.resolve([]) })

    expect(await screen.findByText('No API keys yet.')).toBeInTheDocument()
  })

  it('[FE_5_5] revokes a key after confirming, and reloads the list', async () => {
    const { user, revoke, list } = setup()
    const table = await keysTable()

    await user.click(within(table).getByRole('button', { name: 'Revoke Shop' }))
    expect(revoke).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Yes, revoke Shop' }))

    expect(revoke).toHaveBeenCalledWith('k-1')
    await vi.waitFor(() => expect(list).toHaveBeenCalledTimes(2))
  })

  it('[FE_5_5] keeps the key when the revocation is cancelled', async () => {
    const { user, revoke } = setup()
    const table = await keysTable()

    await user.click(within(table).getByRole('button', { name: 'Revoke Shop' }))
    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(revoke).not.toHaveBeenCalled()
    expect(within(table).getByRole('button', { name: 'Revoke Shop' })).toBeInTheDocument()
  })

  it('[FE_5_5] tells a user of no partner that only partner users manage keys', async () => {
    setup({
      listApiKeys: () =>
        Promise.reject(
          new ApiError(403, [{ status: 403, code: 'partner_user_required', title: 'Forbidden' }]),
        ),
    })

    expect(await screen.findByRole('alert')).toHaveTextContent("Only a partner's users manage its API keys.")
  })

  it('[FE_5_5] says so when the keys cannot be loaded', async () => {
    setup({ listApiKeys: () => Promise.reject(new NetworkError()) })

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not load the API keys: the API could not be reached.',
    )
  })

  it("[FE_5_8] lists the partner's active keys with their prefix and last use, without secrets", async () => {
    setup({ listApiKeys: () => Promise.resolve([shop, till]) })

    const table = await keysTable()
    const [shopRow, tillRow] = within(table).getAllByRole('row').slice(1)
    expect(shopRow).toHaveTextContent('Shop')
    expect(shopRow).toHaveTextContent('le_live_abc…')
    expect(shopRow).toHaveTextContent('Active')
    expect(tillRow).toHaveTextContent('Never')
  })

  it('[FE_5_8] hides revoked keys until asked to show them', async () => {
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

  it('[FE_5_8] says every key is revoked while they are hidden', async () => {
    setup({ listApiKeys: () => Promise.resolve([{ ...shop, revokedAt: '2026-12-05T12:00:00Z' }]) })

    expect(await screen.findByText('No active API keys.')).toBeInTheDocument()
    expect(screen.getByLabelText('Show revoked (1)')).toBeInTheDocument()
  })

  it('[FE_8_13] opens the creation of a key on its own page, above the keys', async () => {
    const { user } = setup()
    const table = await keysTable()

    const create = screen.getByRole('link', { name: 'Create key' })
    expect(create.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    await user.click(create)

    expect(await screen.findByText('The new key page')).toBeInTheDocument()
  })

  it('[FE_8_13] marks the revocation as dangerous', async () => {
    const { user } = setup()
    const table = await keysTable()

    await user.click(within(table).getByRole('button', { name: 'Revoke Shop' }))
    expect(screen.getByRole('button', { name: 'Yes, revoke Shop' })).toHaveClass('button--danger')
  })

  it('[FE_8_14] opens the help on calling the API, with no key needed', async () => {
    const { user } = setup()
    await keysTable()

    await user.click(screen.getByRole('link', { name: 'How to call the API' }))

    expect(await screen.findByText('The help page')).toBeInTheDocument()
  })

  it('[FE_8_15] marks revoked keys and deletes them for good after confirming, then reloads the list', async () => {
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

  it('[FE_8_15] keeps the marked keys when the deletion is cancelled', async () => {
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

  it("[FE_8_16] links to the partner API's reference and its OpenAPI document, in a new tab", async () => {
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

  it('[FE_11_2] shows the addresses each key is accepted from, any address when it has no ranges', async () => {
    setup({
      listApiKeys: () =>
        Promise.resolve([shop, { ...till, allowedIps: ['203.0.113.0/24', '2001:db8::1/128'] }]),
    })

    const table = await keysTable()
    const [shopRow, tillRow] = within(table).getAllByRole('row').slice(1)
    expect(shopRow).toHaveTextContent('Any address')
    expect(tillRow).toHaveTextContent('203.0.113.0/24, 2001:db8::1/128')
  })

  it("[FE_11_2] replaces an active key's addresses, one per line or separated by commas, and reloads the list", async () => {
    const { user, setAllowedIps, list } = setup({
      listApiKeys: () => Promise.resolve([{ ...shop, allowedIps: ['198.51.100.1/32'] }]),
    })
    const table = await keysTable()

    await user.click(within(table).getByRole('button', { name: 'Edit addresses of Shop' }))
    const field = screen.getByLabelText('Addresses of Shop')
    expect(field).toHaveValue('198.51.100.1/32')
    expect(field).toHaveAccessibleDescription(
      'One per line or separated by commas: a single address, such as 203.0.113.7 or 2001:db8::1, or a CIDR ' +
        'range, such as 203.0.113.0/24 or 2001:db8::/32. Leave it empty to accept the key from any address.',
    )
    await user.clear(field)
    await user.type(field, '203.0.113.0/24,{enter} 2001:db8::1 ')
    await user.click(screen.getByRole('button', { name: 'Save addresses' }))

    expect(setAllowedIps).toHaveBeenCalledWith('k-1', ['203.0.113.0/24', '2001:db8::1'])
    await waitFor(() => expect(list).toHaveBeenCalledTimes(2))
    expect(screen.queryByLabelText('Addresses of Shop')).not.toBeInTheDocument()
  })

  it('[FE_11_2] accepts a key from any address again when its addresses are emptied', async () => {
    const { user, setAllowedIps } = setup({
      listApiKeys: () => Promise.resolve([{ ...shop, allowedIps: ['198.51.100.1/32'] }]),
    })
    const table = await keysTable()

    await user.click(within(table).getByRole('button', { name: 'Edit addresses of Shop' }))
    await user.clear(screen.getByLabelText('Addresses of Shop'))
    await user.click(screen.getByRole('button', { name: 'Save addresses' }))

    expect(setAllowedIps).toHaveBeenCalledWith('k-1', [])
  })

  it('[FE_11_2] keeps the addresses when the edit is cancelled', async () => {
    const { user, setAllowedIps } = setup()
    const table = await keysTable()

    await user.click(within(table).getByRole('button', { name: 'Edit addresses of Shop' }))
    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(setAllowedIps).not.toHaveBeenCalled()
    expect(screen.queryByLabelText('Addresses of Shop')).not.toBeInTheDocument()
  })

  it('[FE_11_2] shows an address the API rejects on its field, and a key revoked meanwhile', async () => {
    const invalid = new ApiError(422, [
      {
        status: 422,
        code: 'invalid_format',
        title: 'Invalid attribute',
        detail: 'allowedIps must be a list of IPv4 or IPv6 addresses or CIDR ranges',
        pointer: '/data/attributes/allowedIps',
      },
    ])
    const revoked = new ApiError(409, [
      {
        status: 409,
        code: 'api_key_revoked',
        title: 'Conflict',
        detail: 'a revoked key is no longer limited',
      },
    ])
    const answers = [invalid, revoked]
    const { user } = setup({ setApiKeyAllowedIps: () => Promise.reject(answers.shift()) })
    const table = await keysTable()

    await user.click(within(table).getByRole('button', { name: 'Edit addresses of Shop' }))
    await user.type(screen.getByLabelText('Addresses of Shop'), '203.0.113.7/24')
    await user.click(screen.getByRole('button', { name: 'Save addresses' }))

    expect(await screen.findByLabelText('Addresses of Shop')).toHaveAccessibleDescription(
      'allowedIps must be a list of IPv4 or IPv6 addresses or CIDR ranges',
    )

    await user.click(screen.getByRole('button', { name: 'Save addresses' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not change the addresses: the key was revoked meanwhile.',
    )
  })

  it('[FE_11_2] offers no address edit for a revoked key', async () => {
    const { user } = setup({
      listApiKeys: () => Promise.resolve([{ ...till, revokedAt: '2026-12-05T12:00:00Z' }]),
    })
    await user.click(await screen.findByLabelText('Show revoked (1)'))

    expect(screen.queryByRole('button', { name: 'Edit addresses of Till' })).not.toBeInTheDocument()
  })
})
