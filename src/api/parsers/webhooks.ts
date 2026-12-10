/**
 * The webhooks' documents: the partner's endpoint, its events and their
 * attempts, and what the demo receiver took.
 */

import type {
  Collection,
  DemoDelivery,
  DetailedWebhookEvent,
  WebhookAttempt,
  WebhookEndpoint,
  WebhookEvent,
} from '../types.ts'
import { WEBHOOK_EVENT_STATUSES } from '../types.ts'
import {
  array,
  boolean,
  integer,
  type Json,
  nullableInteger,
  nullableString,
  object,
  oneOf,
  parseCollection,
  resource,
  string,
} from './shared.ts'

function parseWebhookEndpointResource(value: unknown): WebhookEndpoint {
  const data = resource(value, 'webhookEndpoints')
  const attributes = object(data.attributes, 'webhook endpoint attributes')
  return {
    id: string(data.id, 'webhook endpoint id'),
    url: string(attributes.url, 'webhook endpoint url'),
    enabled: boolean(attributes.enabled, 'webhook endpoint enabled'),
    demoReceiver: boolean(attributes.demoReceiver, 'webhook endpoint demoReceiver'),
    demoFailureRate: integer(attributes.demoFailureRate, 'webhook endpoint demoFailureRate'),
    insertedAt: string(attributes.insertedAt, 'webhook endpoint insertedAt'),
    updatedAt: string(attributes.updatedAt, 'webhook endpoint updatedAt'),
    secret: attributes.secret === undefined ? null : string(attributes.secret, 'webhook endpoint secret'),
  }
}

/** The partner's webhook endpoint, with its secret only when it was just rotated (API D62). */
export function parseWebhookEndpointDocument(body: unknown): WebhookEndpoint {
  return parseWebhookEndpointResource(object(body, 'document').data)
}

function parseWebhookEventResource(value: unknown): { event: WebhookEvent; attributes: Json } {
  const data = resource(value, 'webhookEvents')
  const attributes = object(data.attributes, 'webhook event attributes')
  return {
    event: {
      id: string(data.id, 'webhook event id'),
      eventType: string(attributes.eventType, 'webhook event eventType'),
      status: oneOf(WEBHOOK_EVENT_STATUSES, attributes.status, 'webhook event status'),
      transactionId: nullableString(attributes.transactionId, 'webhook event transactionId'),
      importId: nullableString(attributes.importId, 'webhook event importId'),
      insertedAt: string(attributes.insertedAt, 'webhook event insertedAt'),
      updatedAt: string(attributes.updatedAt, 'webhook event updatedAt'),
    },
    attributes,
  }
}

/** The partner's webhook events, newest first, a page at a time. */
export function parseWebhookEventCollection(body: unknown): Collection<WebhookEvent> {
  return parseCollection(object(body, 'document'), (value) => parseWebhookEventResource(value).event)
}

/** An event without its details, as a redelivery answers. */
export function parseWebhookEventDocument(body: unknown): WebhookEvent {
  return parseWebhookEventResource(object(body, 'document').data).event
}

function parseWebhookAttempt(value: unknown): WebhookAttempt {
  const attempt = object(value, 'webhook attempt')
  return {
    number: integer(attempt.number, 'webhook attempt number'),
    url: string(attempt.url, 'webhook attempt url'),
    statusCode: nullableInteger(attempt.statusCode, 'webhook attempt statusCode'),
    error: nullableString(attempt.error, 'webhook attempt error'),
    durationMs: nullableInteger(attempt.durationMs, 'webhook attempt durationMs'),
    attemptedAt: string(attempt.attemptedAt, 'webhook attempt attemptedAt'),
  }
}

/** An event with its payload and its attempts. */
export function parseDetailedWebhookEventDocument(body: unknown): DetailedWebhookEvent {
  const { event, attributes } = parseWebhookEventResource(object(body, 'document').data)
  return {
    ...event,
    payload: attributes.payload,
    attempts: array(attributes.attempts, 'webhook event attempts').map(parseWebhookAttempt),
  }
}

function parseDemoDelivery(value: unknown): DemoDelivery {
  const data = resource(value, 'demoDeliveries')
  const delivery = object(data.attributes, 'demo delivery attributes')
  return {
    id: string(data.id, 'demo delivery id'),
    webhookId: nullableString(delivery.webhookId, 'demo delivery webhookId'),
    eventType: nullableString(delivery.eventType, 'demo delivery eventType'),
    verified: boolean(delivery.verified, 'demo delivery verified'),
    answeredWith: integer(delivery.answeredWith, 'demo delivery answeredWith'),
    receivedAt: string(delivery.receivedAt, 'demo delivery receivedAt'),
    payload: delivery.payload,
  }
}

/** What the demo receiver took for a partner, newest first, as `demoDeliveries` resources. */
export function parseDemoDeliveryList(body: unknown): DemoDelivery[] {
  return array(object(body, 'document').data, 'data').map(parseDemoDelivery)
}
