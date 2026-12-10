import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { Link } from 'react-router'
import type {
  Collection,
  DemoDelivery,
  DetailedWebhookEvent,
  Page,
  WebhookAttempt,
  WebhookEndpoint,
  WebhookEndpointChange,
  WebhookEvent,
} from '../api/types.ts'
import { usePartnerKeys } from '../queries/partnerScope.tsx'
import { describeError } from './describeError.ts'
import { OneTimeSecret } from './OneTimeSecret.tsx'
import { PageLayout } from './PageLayout.tsx'
import { Pagination } from './Pagination.tsx'
import { TableScroll } from './TableScroll.tsx'
import { formatTime } from './time.ts'

type Props = {
  getWebhookEndpoint: () => Promise<WebhookEndpoint>
  putWebhookEndpoint: (change: WebhookEndpointChange) => Promise<WebhookEndpoint>
  rotateWebhookSecret: () => Promise<WebhookEndpoint>
  listWebhookEvents: (page?: Page) => Promise<Collection<WebhookEvent>>
  getWebhookEvent: (id: string) => Promise<DetailedWebhookEvent>
  redeliverWebhookEvent: (id: string) => Promise<WebhookEvent>
  listDemoDeliveries: () => Promise<DemoDelivery[]>
}

const EVENTS_PAGE_SIZE = 20

const STATUS_LABELS: Record<WebhookEvent['status'], string> = {
  pending: 'Pending',
  delivered: 'Delivered',
  failed: 'Failed',
}

/**
 * The partner's webhooks (API D62): its endpoint, the demo receiver by
 * default, with the deliveries it took; the endpoint's secret, shown only
 * when it is rotated; and its events, newest first, each with its attempts,
 * a failed one with its redelivery, and an import's with a link to it.
 */
export function Webhooks(props: Props) {
  const keys = usePartnerKeys().webhooks
  const endpoint = useQuery({ queryKey: keys.endpoint, queryFn: props.getWebhookEndpoint })

  return (
    <section aria-labelledby="webhooks-heading">
      <h2 id="webhooks-heading">Webhooks</h2>
      <p>
        Each earn, redemption, and reversal is sent, signed, to your endpoint, and so is the end of each
        import, in place of its operations.
      </p>
      {endpoint.isPending && <p>Loading the endpoint…</p>}
      {endpoint.isError && <p role="alert">Could not load the endpoint: {describeError(endpoint.error)}.</p>}
      {endpoint.isSuccess && (
        <PageLayout
          side={
            <EndpointSettings
              endpoint={endpoint.data}
              putWebhookEndpoint={props.putWebhookEndpoint}
              rotateWebhookSecret={props.rotateWebhookSecret}
            />
          }
        >
          {endpoint.data.demoReceiver && <DemoDeliveries listDemoDeliveries={props.listDemoDeliveries} />}
          <EventList
            listWebhookEvents={props.listWebhookEvents}
            getWebhookEvent={props.getWebhookEvent}
            redeliverWebhookEvent={props.redeliverWebhookEvent}
          />
        </PageLayout>
      )}
    </section>
  )
}

type EndpointSettingsProps = {
  endpoint: WebhookEndpoint
  putWebhookEndpoint: Props['putWebhookEndpoint']
  rotateWebhookSecret: Props['rotateWebhookSecret']
}

/** Whether a failure rate typed is a whole percentage, from 0 to 100. */
function validFailureRate(text: string): boolean {
  return /^\d{1,3}$/.test(text.trim()) && Number(text) <= 100
}

/**
 * Sets the endpoint: the demo receiver, with the percentage of deliveries it
 * fails to try the retries (API step 8.25), or the partner's own URL, enabled
 * or not. Leaving the demo receiver rotates the secret, which was never shown,
 * so the partner gets one to verify its deliveries.
 */
function EndpointSettings({ endpoint, putWebhookEndpoint, rotateWebhookSecret }: EndpointSettingsProps) {
  const queryClient = useQueryClient()
  const keys = usePartnerKeys().webhooks
  const [demoReceiver, setDemoReceiver] = useState(endpoint.demoReceiver)
  const [url, setUrl] = useState(endpoint.demoReceiver ? '' : endpoint.url)
  const [enabled, setEnabled] = useState(endpoint.enabled)
  const [failureRate, setFailureRate] = useState(String(endpoint.demoFailureRate))
  const [urlError, setUrlError] = useState<string | null>(null)
  const [rateError, setRateError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [secret, setSecret] = useState<string | null>(null)

  const refresh = (changed: WebhookEndpoint) => queryClient.setQueryData(keys.endpoint, changed)

  const rotation = useMutation({
    // The secret goes to this component's state only: the mutation keeps the
    // endpoint without it, so no cache holds it.
    mutationFn: async (): Promise<WebhookEndpoint> => {
      const rotated = await rotateWebhookSecret()
      setSecret(rotated.secret)
      return { ...rotated, secret: null }
    },
    onSuccess: refresh,
    onSettled: () => setConfirming(false),
  })

  const saving = useMutation({
    mutationFn: (change: WebhookEndpointChange) => putWebhookEndpoint(change),
    onSuccess: (saved, change) => {
      refresh(saved)
      if (endpoint.demoReceiver && change.demoReceiver === false) rotation.mutate()
    },
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving.isPending) return
    setSecret(null)
    if (demoReceiver) {
      if (!validFailureRate(failureRate)) return setRateError('Enter a whole number from 0 to 100.')
      setRateError(null)
      return saving.mutate({ enabled, demoReceiver: true, demoFailureRate: Number(failureRate) })
    }

    const trimmed = url.trim()
    if (!trimmed) return setUrlError('URL is required.')
    setUrlError(null)
    saving.mutate({ url: trimmed, enabled, demoReceiver: false })
  }

  return (
    <>
      <form onSubmit={submit} noValidate aria-label="Webhook endpoint">
        <p>
          <label>
            <input
              type="checkbox"
              checked={demoReceiver}
              onChange={(e) => setDemoReceiver(e.target.checked)}
            />{' '}
            Use the demo receiver
          </label>
        </p>
        {demoReceiver && (
          <p>
            <label htmlFor="webhook-failure-rate">Failure rate (%)</label>{' '}
            <input
              id="webhook-failure-rate"
              type="number"
              min={0}
              max={100}
              step={1}
              value={failureRate}
              onChange={(e) => setFailureRate(e.target.value)}
              aria-invalid={rateError ? true : undefined}
              aria-describedby={rateError ? 'webhook-failure-rate-error' : 'webhook-failure-rate-hint'}
            />{' '}
            {rateError ? (
              <span className="field-error" id="webhook-failure-rate-error">
                {rateError}
              </span>
            ) : (
              <span className="muted" id="webhook-failure-rate-hint">
                The demo receiver fails this share of the deliveries at random, to try the retries.
              </span>
            )}
          </p>
        )}
        <p>
          <label htmlFor="webhook-url">Endpoint URL</label>{' '}
          <input
            id="webhook-url"
            type="url"
            placeholder="https://"
            value={demoReceiver ? endpoint.url : url}
            disabled={demoReceiver}
            onChange={(e) => setUrl(e.target.value)}
            aria-invalid={urlError ? true : undefined}
            aria-describedby={urlError ? 'webhook-url-error' : undefined}
          />{' '}
          {urlError && (
            <span className="field-error" id="webhook-url-error">
              {urlError}
            </span>
          )}
        </p>
        <p>
          <label>
            <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} /> Enabled
          </label>
        </p>
        <button type="submit" disabled={saving.isPending}>
          {saving.isPending ? 'Saving…' : 'Save endpoint'}
        </button>
      </form>
      {saving.isError && <p role="alert">Could not save the endpoint: {describeError(saving.error)}.</p>}
      <p>
        {confirming ? (
          <>
            <button
              type="button"
              className="button--danger"
              disabled={rotation.isPending}
              onClick={() => rotation.mutate()}
            >
              Yes, rotate the secret
            </button>{' '}
            <button type="button" onClick={() => setConfirming(false)}>
              Cancel
            </button>
          </>
        ) : (
          <button type="button" onClick={() => setConfirming(true)}>
            Rotate secret
          </button>
        )}
      </p>
      {rotation.isError && <p role="alert">Could not rotate the secret: {describeError(rotation.error)}.</p>}
      {secret && (
        <OneTimeSecret
          label="Signing secret"
          secret={secret}
          note="The previous secret stops working."
          onStored={() => setSecret(null)}
        />
      )}
    </>
  )
}

type DemoDeliveriesProps = { listDemoDeliveries: Props['listDemoDeliveries'] }

/** What the demo receiver took, newest first, as it checked and answered each delivery. */
function DemoDeliveries({ listDemoDeliveries }: DemoDeliveriesProps) {
  const keys = usePartnerKeys().webhooks
  const deliveries = useQuery({
    queryKey: keys.demoDeliveries,
    queryFn: () => listDemoDeliveries(),
  })

  return (
    <section aria-labelledby="demo-deliveries-heading">
      <h3 id="demo-deliveries-heading">Received by the demo receiver</h3>
      <button type="button" onClick={() => deliveries.refetch()}>
        Refresh
      </button>
      {deliveries.isPending && <p>Loading deliveries…</p>}
      {deliveries.isError && (
        <p role="alert">Could not load the deliveries: {describeError(deliveries.error)}.</p>
      )}
      {deliveries.isSuccess &&
        (deliveries.data.length === 0 ? (
          <p className="empty-state">Nothing received yet.</p>
        ) : (
          <TableScroll label="Demo receiver deliveries">
            <table aria-label="Demo receiver deliveries">
              <thead>
                <tr>
                  <th scope="col">Received</th>
                  <th scope="col">Event</th>
                  <th scope="col">Signature</th>
                  <th scope="col">Answer</th>
                </tr>
              </thead>
              <tbody>
                {deliveries.data.map((delivery) => (
                  <tr key={delivery.id}>
                    <td>{formatTime(delivery.receivedAt)}</td>
                    <td>{delivery.eventType ?? 'Unknown'}</td>
                    <td>{delivery.verified ? 'Verified' : 'Invalid'}</td>
                    <td>HTTP {delivery.answeredWith}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
        ))}
    </section>
  )
}

type EventListProps = Pick<Props, 'listWebhookEvents' | 'getWebhookEvent' | 'redeliverWebhookEvent'>

/** The events, newest first, a page at a time; one at a time shows its attempts. */
function EventList({ listWebhookEvents, getWebhookEvent, redeliverWebhookEvent }: EventListProps) {
  const keys = usePartnerKeys().webhooks
  const [page, setPage] = useState<Page>({ number: 1, size: EVENTS_PAGE_SIZE })
  const [selected, setSelected] = useState<string | null>(null)
  const events = useQuery({ queryKey: keys.events(page), queryFn: () => listWebhookEvents(page) })

  return (
    <section aria-labelledby="webhook-events-heading">
      <h3 id="webhook-events-heading">Events</h3>
      {events.isPending && <p>Loading events…</p>}
      {events.isError && <p role="alert">Could not load the events: {describeError(events.error)}.</p>}
      {events.isSuccess &&
        (events.data.items.length === 0 ? (
          <p className="empty-state">No events yet.</p>
        ) : (
          <>
            <TableScroll label="Webhook events">
              <table aria-label="Webhook events">
                <thead>
                  <tr>
                    <th scope="col">Created</th>
                    <th scope="col">Event</th>
                    <th scope="col">Status</th>
                    <th scope="col">Attempts</th>
                  </tr>
                </thead>
                <tbody>
                  {events.data.items.map((event) => (
                    <tr key={event.id}>
                      <td>{formatTime(event.insertedAt)}</td>
                      <td>
                        {event.eventType}
                        {event.importId !== null && (
                          <>
                            {' '}
                            <Link to={`../imports/${event.importId}`} relative="path">
                              See the import
                            </Link>
                          </>
                        )}
                      </td>
                      <td>{STATUS_LABELS[event.status]}</td>
                      <td>
                        <button
                          type="button"
                          aria-label={`Attempts of ${event.id}`}
                          aria-expanded={selected === event.id}
                          onClick={() => setSelected(selected === event.id ? null : event.id)}
                        >
                          {selected === event.id ? 'Hide' : 'Show'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableScroll>
            <Pagination
              label="Webhook event pages"
              pages={events.data.pages}
              total={events.data.total}
              noun={['event', 'events']}
              onPage={setPage}
            />
          </>
        ))}
      {selected && (
        <EventAttempts
          eventId={selected}
          getWebhookEvent={getWebhookEvent}
          redeliverWebhookEvent={redeliverWebhookEvent}
        />
      )}
    </section>
  )
}

type EventAttemptsProps = { eventId: string } & Pick<Props, 'getWebhookEvent' | 'redeliverWebhookEvent'>

/** One event's attempts, with the endpoint's answer or why there was none, and its redelivery if it failed. */
function EventAttempts({ eventId, getWebhookEvent, redeliverWebhookEvent }: EventAttemptsProps) {
  const queryClient = useQueryClient()
  const keys = usePartnerKeys().webhooks
  const event = useQuery({ queryKey: keys.event(eventId), queryFn: () => getWebhookEvent(eventId) })
  const redelivery = useMutation({
    mutationFn: () => redeliverWebhookEvent(eventId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.all }),
  })

  return (
    <section aria-label={`Event ${eventId}`}>
      <h4>Event {eventId}</h4>
      {event.isPending && <p>Loading attempts…</p>}
      {event.isError && <p role="alert">Could not load the event: {describeError(event.error)}.</p>}
      {event.isSuccess && (
        <>
          {event.data.status === 'failed' && (
            <button type="button" disabled={redelivery.isPending} onClick={() => redelivery.mutate()}>
              Redeliver {eventId}
            </button>
          )}
          {redelivery.isError && (
            <p role="alert">Could not redeliver the event: {describeError(redelivery.error)}.</p>
          )}
          {event.data.attempts.length === 0 ? (
            <p className="empty-state">No attempts yet.</p>
          ) : (
            <TableScroll label={`Attempts of ${eventId}`}>
              <table aria-label={`Attempts of ${eventId}`}>
                <thead>
                  <tr>
                    <th scope="col">#</th>
                    <th scope="col">Sent</th>
                    <th scope="col">Answer</th>
                    <th scope="col">Duration</th>
                  </tr>
                </thead>
                <tbody>
                  {event.data.attempts.map((attempt) => (
                    <tr key={attempt.number}>
                      <td>{attempt.number}</td>
                      <td>{formatTime(attempt.attemptedAt)}</td>
                      <td>{answer(attempt)}</td>
                      <td>{attempt.durationMs === null ? '—' : `${attempt.durationMs} ms`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableScroll>
          )}
        </>
      )}
    </section>
  )
}

/** The endpoint's status code, or the error that left the attempt without one. */
const answer = (attempt: WebhookAttempt) =>
  attempt.statusCode === null ? (attempt.error ?? 'No answer') : `HTTP ${attempt.statusCode}`
