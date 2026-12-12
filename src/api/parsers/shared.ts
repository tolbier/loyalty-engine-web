/**
 * The JSON:API helpers every parser shares, and the documents of no capability:
 * the health check, errors, and an empty answer.
 */

import type { ApiErrorObject } from '../errors.ts'
import type { ApiSettings, Collection, Health, Page } from '../types.ts'

/**
 * Parsers from JSON:API documents to the client's types. Each throws a
 * FormatProblem with a short reason when the document has another shape.
 */
export class FormatProblem extends Error {}

export type Json = Record<string, unknown>

export function object(value: unknown, what: string): Json {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new FormatProblem(`${what} is not an object`)
  }
  return value as Json
}

export function array(value: unknown, what: string): unknown[] {
  if (!Array.isArray(value)) throw new FormatProblem(`${what} is not an array`)
  return value
}

export function string(value: unknown, what: string): string {
  if (typeof value !== 'string') throw new FormatProblem(`${what} is not a string`)
  return value
}

export function integer(value: unknown, what: string): number {
  if (!Number.isInteger(value)) throw new FormatProblem(`${what} is not an integer`)
  return value as number
}

export function resource(value: unknown, type: string): Json {
  const data = object(value, `${type} resource`)
  if (data.type !== type) throw new FormatProblem(`resource is not of type ${type}`)
  return data
}

export type Included = Json[]

export function includedResources(document: Json): Included {
  const included = document.included === undefined ? [] : array(document.included, 'included')
  return included.map((entry) => object(entry, 'included resource'))
}

/** Reads `page[number]` and `page[size]` from a pagination link, or null. */
function parsePageLink(value: unknown, what: string): Page | null {
  if (value === null || value === undefined) return null
  const params = new URL(string(value, what), 'http://link.invalid').searchParams
  const number = Number(params.get('page[number]'))
  const size = Number(params.get('page[size]'))
  if (!Number.isInteger(number) || !Number.isInteger(size) || number < 1 || size < 1) {
    throw new FormatProblem(`${what} has no valid page`)
  }
  return { number, size }
}

export function parseCollection<T>(document: Json, parseItem: (value: unknown) => T): Collection<T> {
  const links = object(document.links, 'links')
  return {
    items: array(document.data, 'data').map(parseItem),
    total: integer(object(document.meta, 'meta').total, 'meta.total'),
    pages: {
      first: parsePageLink(links.first, 'links.first'),
      prev: parsePageLink(links.prev, 'links.prev'),
      next: parsePageLink(links.next, 'links.next'),
      last: parsePageLink(links.last, 'links.last'),
    },
  }
}

export function nullableString(value: unknown, what: string): string | null {
  return value === null ? null : string(value, what)
}

export function oneOf<T extends string>(values: readonly T[], value: unknown, what: string): T {
  const text = string(value, what)
  if (!(values as readonly string[]).includes(text)) throw new FormatProblem(`${what} is unknown`)
  return text as T
}

export function parseHealthDocument(body: unknown): Health {
  const meta = object(object(body, 'document').meta, 'meta')
  return { status: string(meta.status, 'meta.status') }
}

/** The limits in force that the client follows; the others are ignored. */
export function parseSettingsDocument(body: unknown): ApiSettings {
  const attributes = object(
    resource(object(body, 'document').data, 'settings').attributes,
    'settings attributes',
  )
  const imports = object(attributes.imports, 'settings imports')
  const pagination = object(attributes.pagination, 'settings pagination')

  return {
    imports: {
      maxBytes: integer(imports.maxBytes, 'settings imports.maxBytes'),
      maxLines: integer(imports.maxLines, 'settings imports.maxLines'),
    },
    pagination: { maxSize: integer(pagination.maxSize, 'settings pagination.maxSize') },
  }
}

export function parseErrorDocument(body: unknown): ApiErrorObject[] {
  const errors = array(object(body, 'document').errors, 'errors')
  if (errors.length === 0) throw new FormatProblem('errors is empty')

  return errors.map((value) => {
    const error = object(value, 'error')
    const status = Number(string(error.status, 'error status'))
    const parsed: ApiErrorObject = {
      status: integer(status, 'error status'),
      code: string(error.code, 'error code'),
      title: string(error.title, 'error title'),
    }
    if (error.detail !== undefined) parsed.detail = string(error.detail, 'error detail')
    if (error.source !== undefined) {
      parsed.pointer = string(object(error.source, 'error source').pointer, 'error pointer')
    }
    return parsed
  })
}

/** An answer whose document carries nothing the client needs, such as a 202 or a 204. */
export function parseNothing(_body: unknown): void {}

export function boolean(value: unknown, what: string): boolean {
  if (typeof value !== 'boolean') throw new FormatProblem(`${what} is not a boolean`)
  return value
}

export function nullableInteger(value: unknown, what: string): number | null {
  return value === null ? null : integer(value, what)
}
