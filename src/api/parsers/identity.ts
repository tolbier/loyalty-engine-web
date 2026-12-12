/** Identity's documents: the session, the partner's users, and its API keys. */

import type { ApiKey, CreatedApiKey, PartnerUser, Session } from '../types.ts'
import { array, type Json, nullableString, object, resource, string } from './shared.ts'

function parseApiKeyResource(value: unknown): { key: ApiKey; attributes: Json } {
  const data = resource(value, 'apiKeys')
  const attributes = object(data.attributes, 'API key attributes')
  return {
    key: {
      id: string(data.id, 'API key id'),
      name: string(attributes.name, 'API key name'),
      prefix: string(attributes.prefix, 'API key prefix'),
      insertedAt: string(attributes.insertedAt, 'API key insertedAt'),
      lastUsedAt: nullableString(attributes.lastUsedAt, 'API key lastUsedAt'),
      revokedAt: nullableString(attributes.revokedAt, 'API key revokedAt'),
      allowedIps: array(attributes.allowedIps, 'API key allowedIps').map((range) =>
        string(range, 'API key allowed IP'),
      ),
    },
    attributes,
  }
}

/** The partner's API keys, a document without pages. */
function parsePartnerUser(value: unknown): PartnerUser {
  const data = resource(value, 'users')
  const attributes = object(data.attributes, 'user attributes')
  return {
    id: string(data.id, 'user id'),
    email: string(attributes.email, 'user email'),
    roles: array(attributes.roles, 'user roles').map((role) => string(role, 'user role')),
  }
}

/** The users of a partner (API D59). */
export function parsePartnerUserList(body: unknown): PartnerUser[] {
  return array(object(body, 'document').data, 'data').map(parsePartnerUser)
}

/** A colleague invited to the partner (API D59). */
export function parsePartnerUserDocument(body: unknown): PartnerUser {
  return parsePartnerUser(object(body, 'document').data)
}

export function parseApiKeyList(body: unknown): ApiKey[] {
  const data = array(object(body, 'document').data, 'data')
  return data.map((value) => parseApiKeyResource(value).key)
}

export function parseApiKeyDocument(body: unknown): ApiKey {
  return parseApiKeyResource(object(body, 'document').data).key
}

/** A new API key, whose document carries its secret once. */
export function parseCreatedApiKeyDocument(body: unknown): CreatedApiKey {
  const { key, attributes } = parseApiKeyResource(object(body, 'document').data)
  return { ...key, key: string(attributes.key, 'API key secret') }
}

/** The current user and, with the session cookie, its CSRF token (API D42). */
export function parseSessionDocument(body: unknown): Session {
  const document = object(body, 'document')
  const data = resource(document.data, 'users')
  const attributes = object(data.attributes, 'user attributes')
  const meta = document.meta === undefined ? {} : object(document.meta, 'meta')
  return {
    user: {
      id: string(data.id, 'user id'),
      email: string(attributes.email, 'user email'),
      roles: array(attributes.roles, 'user roles').map((role) => string(role, 'role')),
    },
    csrfToken: meta.csrfToken === undefined ? null : string(meta.csrfToken, 'meta.csrfToken'),
  }
}
