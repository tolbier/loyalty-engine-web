import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/errors.ts'
import type {
  Collection,
  DemoDelivery,
  DetailedWebhookEvent,
  WebhookEndpoint,
  WebhookEndpointChange,
  WebhookEvent,
} from '../api/types.ts'
import { cachedData } from '../test/cachedData.ts'
import { renderWithQueries } from '../test/renderWithQueries.tsx'
import { Webhooks } from './Webhooks.tsx'

const demoEndpoint: WebhookEndpoint = {
  id: 'p-1',
  url: 'http://api.test/api/demo/webhook-receiver/p-1',
  enabled: true,
  demoReceiver: true,
  demoFailureRate: 0,
  insertedAt: '2026-12-08T10:00:00Z',
  updatedAt: '2026-12-08T10:00:00Z',
  secret: null,
}

const ownEndpoint: WebhookEndpoint = {
  ...demoEndpoint,
  url: 'https://shop.example/hooks',
  demoReceiver: false,
  demoFailureRate: 0,
}

const failed: WebhookEvent = {
  id: 'evt_1',
  eventType: 'transaction.earned',
  status: 'failed',
  transactionId: 't-1',
  importId: null,
  insertedAt: '2026-12-08T10:00:00Z',
  updatedAt: '2026-12-08T11:00:00Z',
}

const delivered: WebhookEvent = {
  ...failed,
  id: 'evt_2',
  status: 'delivered',
  eventType: 'transaction.redeemed',
}

const importEnded: WebhookEvent = {
  ...delivered,
  id: 'evt_3',
  eventType: 'import.completed',
  transactionId: null,
  importId: 'i-1',
}

const failedDetails: DetailedWebhookEvent = {
  ...failed,
  payload: { id: 'evt_1' },
  attempts: [
    {
      number: 1,
      url: 'https://shop.example/hooks',
      statusCode: 503,
      error: null,
      durationMs: 40,
      attemptedAt: '2026-12-08T10:00:05Z',
    },
    {
      number: 2,
      url: 'https://shop.example/hooks',
      statusCode: null,
      error: 'timeout',
      durationMs: null,
      attemptedAt: '2026-12-08T10:05:05Z',
    },
  ],
}

const page = (items: WebhookEvent[]): Collection<WebhookEvent> => ({
  items,
  total: items.length,
  pages: { first: null, prev: null, next: null, last: null },
})

const receipt: DemoDelivery = {
  id: 'd-1',
  webhookId: 'evt_2',
  eventType: 'transaction.redeemed',
  verified: true,
  answeredWith: 204,
  receivedAt: '2026-12-08T10:00:05Z',
  payload: { id: 'evt_2' },
}

function setup({
  endpoint = demoEndpoint,
  events = [failed, delivered],
  redeliverError,
}: {
  endpoint?: WebhookEndpoint
  events?: WebhookEvent[]
  redeliverError?: Error
} = {}) {
  const user = userEvent.setup()
  let current = endpoint
  let shown = events
  const api = {
    getWebhookEndpoint: vi.fn(() => Promise.resolve(current)),
    putWebhookEndpoint: vi.fn((change: WebhookEndpointChange) => {
      current = {
        ...current,
        ...change,
        url: change.demoReceiver ? demoEndpoint.url : (change.url ?? current.url),
      }
      return Promise.resolve(current)
    }),
    rotateWebhookSecret: vi.fn(() => Promise.resolve({ ...current, secret: 'whsec_n3w' })),
    listWebhookEvents: vi.fn(() => Promise.resolve(page(shown))),
    getWebhookEvent: vi.fn((id: string) =>
      Promise.resolve(
        id === 'evt_1'
          ? { ...failedDetails, status: shown[0]?.status ?? 'failed' }
          : { ...delivered, payload: {}, attempts: [] },
      ),
    ),
    redeliverWebhookEvent: vi.fn((id: string) => {
      if (redeliverError) return Promise.reject(redeliverError)
      shown = shown.map((event) => (event.id === id ? { ...event, status: 'pending' as const } : event))
      return Promise.resolve({ ...failed, status: 'pending' as const })
    }),
    listDemoDeliveries: vi.fn(() => Promise.resolve([receipt])),
  }
  const { client } = renderWithQueries(
    <MemoryRouter initialEntries={['/partner/webhooks']}>
      <Routes>
        <Route path="/partner/webhooks" element={<Webhooks {...api} />} />
      </Routes>
    </MemoryRouter>,
  )
  return { user, api, client }
}

const eventsTable = () => screen.findByRole('table', { name: 'Webhook events' })

describe('Webhooks', () => {
  it('[FE_8_1] shows the demo receiver as the default endpoint, and what it received', async () => {
    setup()

    expect(await screen.findByLabelText('Use the demo receiver')).toBeChecked()
    expect(screen.getByLabelText('Endpoint URL')).toBeDisabled()
    const received = await screen.findByRole('table', { name: 'Demo receiver deliveries' })
    expect(within(received).getAllByRole('row')[1]).toHaveTextContent('transaction.redeemed')
    expect(within(received).getAllByRole('row')[1]).toHaveTextContent('Verified')
  })

  it('[FE_8_1] rejects an empty URL before calling the API', async () => {
    const { user, api } = setup({ endpoint: ownEndpoint })

    await user.clear(await screen.findByLabelText('Endpoint URL'))
    await user.click(screen.getByRole('button', { name: 'Save endpoint' }))

    expect(screen.getByText('URL is required.')).toBeInTheDocument()
    expect(api.putWebhookEndpoint).not.toHaveBeenCalled()
  })

  it('[FE_8_1] disables the endpoint, and rotates the secret after a confirmation', async () => {
    const { user, api } = setup({ endpoint: ownEndpoint })

    await user.click(await screen.findByLabelText('Enabled'))
    await user.click(screen.getByRole('button', { name: 'Save endpoint' }))
    expect(api.putWebhookEndpoint).toHaveBeenCalledWith({
      url: 'https://shop.example/hooks',
      enabled: false,
      demoReceiver: false,
    })
    expect(api.rotateWebhookSecret).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Rotate secret' }))
    await user.click(screen.getByRole('button', { name: 'Yes, rotate the secret' }))
    expect(await screen.findByRole('status')).toHaveTextContent('whsec_n3w')
  })

  it('[FE_8_1] lists the events with their status, and shows why a delivery failed', async () => {
    const { user } = setup()

    const [, failedRow, deliveredRow] = within(await eventsTable()).getAllByRole('row')
    expect(failedRow).toHaveTextContent('transaction.earned')
    expect(failedRow).toHaveTextContent('Failed')
    expect(deliveredRow).toHaveTextContent('Delivered')

    await user.click(within(failedRow as HTMLElement).getByRole('button', { name: 'Attempts of evt_1' }))
    const attempts = await screen.findByRole('table', { name: 'Attempts of evt_1' })
    const [, first, second] = within(attempts).getAllByRole('row')
    expect(first).toHaveTextContent('HTTP 503')
    expect(second).toHaveTextContent('timeout')
    expect(screen.queryByRole('button', { name: 'Redeliver evt_2' })).not.toBeInTheDocument()
  })

  it('[FE_8_1] redelivers a failed event and shows its new status', async () => {
    const { user, api } = setup()

    const failedRow = within(await eventsTable()).getAllByRole('row')[1] as HTMLElement
    await user.click(within(failedRow).getByRole('button', { name: 'Attempts of evt_1' }))
    await user.click(await screen.findByRole('button', { name: 'Redeliver evt_1' }))

    expect(api.redeliverWebhookEvent).toHaveBeenCalledWith('evt_1')
    expect(await within(await eventsTable()).findByText('Pending')).toBeInTheDocument()
  })

  it('[FE_8_2] says why a redelivery failed, and keeps the event failed', async () => {
    const conflict = new ApiError(409, [
      { status: 409, code: 'not_failed', title: 'Conflict', detail: 'Only a failed event is redelivered' },
    ])
    const { user } = setup({ redeliverError: conflict })

    const failedRow = within(await eventsTable()).getAllByRole('row')[1] as HTMLElement
    await user.click(within(failedRow).getByRole('button', { name: 'Attempts of evt_1' }))
    await user.click(await screen.findByRole('button', { name: 'Redeliver evt_1' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not redeliver the event')
    expect(within(await eventsTable()).getByText('Failed')).toBeInTheDocument()
  })

  it("[FE_8_3] sets the partner's own URL, and shows its new secret once, keeping it in no cache", async () => {
    const { user, api, client } = setup()

    await user.click(await screen.findByLabelText('Use the demo receiver'))
    await user.type(screen.getByLabelText('Endpoint URL'), 'https://shop.example/hooks')
    await user.click(screen.getByRole('button', { name: 'Save endpoint' }))

    expect(api.putWebhookEndpoint).toHaveBeenCalledWith({
      url: 'https://shop.example/hooks',
      enabled: true,
      demoReceiver: false,
    })
    // The demo receiver's secret was never shown, so the partner gets a new one.
    expect(api.rotateWebhookSecret).toHaveBeenCalledOnce()
    const secret = await screen.findByRole('status')
    expect(secret).toHaveTextContent('whsec_n3w')
    expect(secret).toHaveTextContent('it will not be shown again')
    expect(cachedData(client)).not.toContain('whsec_n3w')

    await user.click(within(secret).getByRole('button', { name: 'I have stored it' }))
    expect(screen.queryByText('whsec_n3w')).not.toBeInTheDocument()
    expect(screen.queryByRole('table', { name: 'Demo receiver deliveries' })).not.toBeInTheDocument()
  })

  it("[FE_8_22] sets the demo receiver's failure rate, shown only for it, from 0 to 100", async () => {
    const { user, api } = setup({ endpoint: { ...demoEndpoint, demoFailureRate: 20 } })

    const rate = await screen.findByLabelText('Failure rate (%)')
    expect(rate).toHaveValue(20)

    await user.clear(rate)
    await user.type(rate, '101')
    await user.click(screen.getByRole('button', { name: 'Save endpoint' }))
    expect(screen.getByText('Enter a whole number from 0 to 100.')).toBeInTheDocument()
    expect(rate).toHaveAttribute('aria-invalid', 'true')
    expect(api.putWebhookEndpoint).not.toHaveBeenCalled()

    await user.clear(rate)
    await user.type(rate, '50')
    await user.click(screen.getByRole('button', { name: 'Save endpoint' }))
    expect(api.putWebhookEndpoint).toHaveBeenCalledWith({
      enabled: true,
      demoReceiver: true,
      demoFailureRate: 50,
    })

    await user.click(screen.getByLabelText('Use the demo receiver'))
    expect(screen.queryByLabelText('Failure rate (%)')).not.toBeInTheDocument()
  })

  it('[FE_10_3] links the event of an import, and only of an import, to its page', async () => {
    setup({ events: [importEnded, failed] })

    const [, importRow, movementRow] = within(await eventsTable()).getAllByRole('row') as HTMLElement[]
    expect(importRow).toHaveTextContent('import.completed')
    expect(within(importRow as HTMLElement).getByRole('link', { name: 'See the import' })).toHaveAttribute(
      'href',
      '/partner/imports/i-1',
    )
    expect(within(movementRow as HTMLElement).queryByRole('link')).not.toBeInTheDocument()
  })
})
