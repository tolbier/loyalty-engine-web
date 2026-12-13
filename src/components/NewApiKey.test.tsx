import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/errors.ts'
import type { CreatedApiKey } from '../api/types.ts'
import { partnerKeys } from '../queries/keys.ts'
import { cachedData } from '../test/cachedData.ts'
import { renderWithQueries } from '../test/renderWithQueries.tsx'
import { NewApiKey } from './NewApiKey.tsx'

const created: CreatedApiKey = {
  id: 'k-2',
  name: 'Till',
  prefix: 'le_live_def',
  insertedAt: '2026-12-05T10:00:00Z',
  lastUsedAt: null,
  revokedAt: null,
  allowedIps: [],
  key: 'le_live_def_s3cr3t',
}

function setup(
  createApiKey: (name: string, allowedIps: string[]) => Promise<CreatedApiKey> = () =>
    Promise.resolve(created),
) {
  const user = userEvent.setup()
  const create = vi.fn(createApiKey)
  const { client } = renderWithQueries(
    <MemoryRouter initialEntries={['/api-keys/new']}>
      <Routes>
        <Route path="/api-keys" element={<p>The keys</p>} />
        <Route path="/api-keys/new" element={<NewApiKey createApiKey={create} />} />
      </Routes>
    </MemoryRouter>,
  )
  client.setQueryData(partnerKeys('own').apiKeys, [])
  return { user, create, client }
}

describe('NewApiKey', () => {
  it('[FE_8_13] creates a key and shows its secret once, with a warning to store it, keeping it in no cache', async () => {
    const { user, create, client } = setup()

    await user.type(screen.getByLabelText('Name'), ' Till ')
    await user.click(screen.getByRole('button', { name: 'Create key' }))

    expect(create).toHaveBeenCalledWith('Till', [])
    const shown = await screen.findByRole('status')
    expect(shown).toHaveTextContent('le_live_def_s3cr3t')
    expect(shown).toHaveTextContent('Copy it now: it will not be shown again.')
    expect(screen.queryByLabelText('Name')).not.toBeInTheDocument()
    expect(client.getQueryState(partnerKeys('own').apiKeys)?.isInvalidated).toBe(true)
    expect(cachedData(client)).not.toContain('le_live_def_s3cr3t')
  })

  it('[FE_8_13] goes back to the keys once the key is stored', async () => {
    const { user } = setup()

    await user.type(screen.getByLabelText('Name'), 'Till')
    await user.click(screen.getByRole('button', { name: 'Create key' }))
    await user.click(await screen.findByRole('button', { name: 'I have stored it' }))

    expect(await screen.findByText('The keys')).toBeInTheDocument()
    expect(screen.queryByText('le_live_def_s3cr3t')).not.toBeInTheDocument()
  })

  it('[FE_8_13] goes back to the keys without creating one', async () => {
    const { user, create } = setup()

    await user.click(screen.getByRole('link', { name: 'Back to API keys' }))

    expect(await screen.findByText('The keys')).toBeInTheDocument()
    expect(create).not.toHaveBeenCalled()
  })

  it('[FE_8_13] needs a name before sending anything, marked as an error', async () => {
    const { user, create } = setup()

    await user.click(screen.getByRole('button', { name: 'Create key' }))

    expect(screen.getByLabelText('Name')).toHaveAccessibleDescription('Name is required.')
    expect(screen.getByText('Name is required.')).toHaveClass('field-error')
    expect(create).not.toHaveBeenCalled()
  })

  it('[FE_8_13] shows a name the API rejects on its field', async () => {
    const { user } = setup(() =>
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
    )

    await user.type(screen.getByLabelText('Name'), 'Till')
    await user.click(screen.getByRole('button', { name: 'Create key' }))

    expect(await screen.findByText('name is longer than 100 characters')).toBeInTheDocument()
  })

  it("[FE_10_3] shows curl examples of every task of the partner's API, by group, with the new key", async () => {
    const { user } = setup()

    await user.type(screen.getByLabelText('Name'), 'Till')
    await user.click(screen.getByRole('button', { name: 'Create key' }))

    const examples = await screen.findByRole('region', { name: 'Try the new key' })
    expect(examples).toHaveTextContent('export LOYALTY_API_KEY=le_live_def_s3cr3t')
    expect(examples).toHaveTextContent('export LOYALTY_API=http://api.test')
    expect(Array.from(examples.querySelectorAll('summary')).map((summary) => summary.textContent)).toEqual([
      'Programs and members',
      'Points',
      'Transactions and activity',
      'Imports',
      'Webhooks',
    ])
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
      'Upload a file of customers and operations',
      'List your imports',
      'Show an import',
      "List an import's failed rows",
      'List your webhook events',
      'Show a webhook event with its attempts',
      'Redeliver a failed webhook event',
    ])
    expect(examples).toHaveTextContent(
      'curl -X POST "$LOYALTY_API/api/v1/wallets/$WALLET_ID/earn" -H "Authorization: Bearer $LOYALTY_API_KEY"',
    )
    expect(examples).toHaveTextContent('-H "Idempotency-Key: $(uuidgen)"')
    // The file's currency is the shell's, as the other examples'.
    expect(examples).toHaveTextContent('cat > import.jsonl <<END')
    expect(examples).toHaveTextContent('"currency":"$CURRENCY"')
    expect(examples).toHaveTextContent(
      'curl -X POST "$LOYALTY_API/api/v1/imports" -H "Authorization: Bearer $LOYALTY_API_KEY" \\ ' +
        '-H "Content-Type: application/jsonl" \\ --data-binary @import.jsonl',
    )
  })

  it('[FE_11_2] creates a key limited to the addresses given, one per line or separated by commas', async () => {
    const { user, create } = setup()

    expect(screen.getByLabelText('Allowed addresses')).toHaveAccessibleDescription(
      'Optional. One per line or separated by commas: a single address, such as 203.0.113.7 or 2001:db8::1, ' +
        'or a CIDR range, such as 203.0.113.0/24 or 2001:db8::/32. Leave it empty to accept the key from any address.',
    )
    await user.type(screen.getByLabelText('Name'), 'Till')
    await user.type(screen.getByLabelText('Allowed addresses'), '203.0.113.7{enter}2001:db8::/32, ')
    await user.click(screen.getByRole('button', { name: 'Create key' }))

    expect(create).toHaveBeenCalledWith('Till', ['203.0.113.7', '2001:db8::/32'])
  })

  it('[FE_11_2] shows addresses the API rejects on their field', async () => {
    const { user } = setup(() =>
      Promise.reject(
        new ApiError(422, [
          {
            status: 422,
            code: 'invalid_format',
            title: 'Invalid attribute',
            detail: 'allowedIps must be a list of IPv4 or IPv6 addresses or CIDR ranges',
            pointer: '/data/attributes/allowedIps',
          },
        ]),
      ),
    )

    await user.type(screen.getByLabelText('Name'), 'Till')
    await user.type(screen.getByLabelText('Allowed addresses'), 'localhost')
    await user.click(screen.getByRole('button', { name: 'Create key' }))

    await vi.waitFor(() =>
      expect(screen.getByLabelText('Allowed addresses')).toHaveAccessibleDescription(
        'allowedIps must be a list of IPv4 or IPv6 addresses or CIDR ranges',
      ),
    )
  })
})
