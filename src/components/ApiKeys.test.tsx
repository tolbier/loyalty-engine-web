import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ApiError, NetworkError } from '../api/errors.ts'
import type { ApiKey, CreatedApiKey } from '../api/types.ts'
import { cachedData } from '../test/cachedData.ts'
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

const created: CreatedApiKey = { ...till, key: 'le_live_def_s3cr3t' }

function setup({
  listApiKeys = () => Promise.resolve([shop]),
  createApiKey = () => Promise.resolve(created),
  revokeApiKey = (id: string) => Promise.resolve({ ...shop, id, revokedAt: '2026-12-05T12:00:00Z' }),
}: {
  listApiKeys?: () => Promise<ApiKey[]>
  createApiKey?: (name: string) => Promise<CreatedApiKey>
  revokeApiKey?: (id: string) => Promise<ApiKey>
} = {}) {
  const user = userEvent.setup()
  const list = vi.fn(listApiKeys)
  const create = vi.fn(createApiKey)
  const revoke = vi.fn(revokeApiKey)
  const { client } = renderWithQueries(
    <ApiKeys listApiKeys={list} createApiKey={create} revokeApiKey={revoke} />,
  )
  return { user, list, create, revoke, client }
}

const keysTable = () => screen.findByRole('table', { name: 'API keys' })

describe('ApiKeys', () => {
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

  it('creates a key and shows its secret once, with a warning to store it, keeping it in no cache', async () => {
    const { user, create, list, client } = setup()
    await keysTable()

    await user.type(screen.getByLabelText('Name'), ' Till ')
    await user.click(screen.getByRole('button', { name: 'Create key' }))

    expect(create).toHaveBeenCalledWith('Till')
    const shown = await screen.findByRole('status')
    expect(shown).toHaveTextContent('le_live_def_s3cr3t')
    expect(shown).toHaveTextContent('Copy it now: it will not be shown again.')
    expect(list).toHaveBeenCalledTimes(2)
    expect(screen.getByLabelText('Name')).toHaveValue('')
    expect(cachedData(client)).not.toContain('le_live_def_s3cr3t')

    await user.click(screen.getByRole('button', { name: 'I have stored it' }))
    expect(screen.queryByText('le_live_def_s3cr3t')).not.toBeInTheDocument()
  })

  it("shows, with a new key and above the keys, curl examples of every task of the partner's API, until it is stored", async () => {
    const { user, client } = setup()
    const table = await keysTable()

    await user.type(screen.getByLabelText('Name'), 'Till')
    await user.click(screen.getByRole('button', { name: 'Create key' }))

    const examples = await screen.findByRole('region', { name: 'Try the new key' })
    expect(examples.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(examples).toHaveTextContent('export LOYALTY_API_KEY=le_live_def_s3cr3t')
    expect(examples).toHaveTextContent('export LOYALTY_API=http://api.test')
    expect(
      within(examples)
        .getAllByRole('heading', { level: 4 })
        .map((heading) => heading.textContent),
    ).toEqual([
      'List your programs',
      'Enrol a member',
      'List your members',
      'Fetch a member',
      "List a member's wallets",
      'Earn points',
      'Redeem points',
      'Reverse a transaction',
      'List your transactions',
      'Fetch a transaction',
      "List a wallet's transactions",
      'Summarize your activity',
      'List your webhook events',
      'Show a webhook event with its attempts',
      'Redeliver a failed webhook event',
    ])
    expect(examples).toHaveTextContent(
      'curl -X POST "$LOYALTY_API/api/v1/wallets/$WALLET_ID/earn" -H "Authorization: Bearer $LOYALTY_API_KEY"',
    )
    expect(examples).toHaveTextContent('-H "Idempotency-Key: $(uuidgen)"')
    expect(cachedData(client)).not.toContain('le_live_def_s3cr3t')

    await user.click(screen.getByRole('button', { name: 'I have stored it' }))
    expect(screen.queryByRole('region', { name: 'Try the new key' })).not.toBeInTheDocument()
  })

  it('needs a name before sending anything', async () => {
    const { user, create } = setup()
    await keysTable()

    await user.click(screen.getByRole('button', { name: 'Create key' }))

    expect(screen.getByLabelText('Name')).toHaveAccessibleDescription('Name is required.')
    expect(create).not.toHaveBeenCalled()
  })

  it('shows a name the API rejects on its field', async () => {
    const { user } = setup({
      createApiKey: () =>
        Promise.reject(
          new ApiError(422, [
            {
              status: 422,
              code: 'too_long',
              title: 'Unprocessable Content',
              detail: 'name is longer than 100 characters',
              pointer: '/data/attributes/name',
            },
          ]),
        ),
    })
    await keysTable()

    await user.type(screen.getByLabelText('Name'), 'Till')
    await user.click(screen.getByRole('button', { name: 'Create key' }))

    expect(await screen.findByText('name is longer than 100 characters')).toBeInTheDocument()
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

  it('marks the revocation as dangerous and the field error as an error', async () => {
    const { user } = setup()
    const table = await keysTable()

    await user.click(screen.getByRole('button', { name: 'Create key' }))
    expect(screen.getByText('Name is required.')).toHaveClass('field-error')

    await user.click(within(table).getByRole('button', { name: 'Revoke Shop' }))
    expect(screen.getByRole('button', { name: 'Yes, revoke Shop' })).toHaveClass('button--danger')
  })
})
