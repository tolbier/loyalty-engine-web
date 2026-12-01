import type { ApiErrorObject } from './errors.ts'
import type { Collection, Health, Member, Page, Wallet } from './types.ts'

/**
 * Parsers from JSON:API documents to the client's types. Each throws a
 * FormatProblem with a short reason when the document has another shape.
 */
export class FormatProblem extends Error {}

type Json = Record<string, unknown>

function object(value: unknown, what: string): Json {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new FormatProblem(`${what} is not an object`)
  }
  return value as Json
}

function array(value: unknown, what: string): unknown[] {
  if (!Array.isArray(value)) throw new FormatProblem(`${what} is not an array`)
  return value
}

function string(value: unknown, what: string): string {
  if (typeof value !== 'string') throw new FormatProblem(`${what} is not a string`)
  return value
}

function integer(value: unknown, what: string): number {
  if (!Number.isInteger(value)) throw new FormatProblem(`${what} is not an integer`)
  return value as number
}

function resource(value: unknown, type: string): Json {
  const data = object(value, `${type} resource`)
  if (data.type !== type) throw new FormatProblem(`resource is not of type ${type}`)
  return data
}

function parseWallet(value: unknown): Wallet {
  const data = resource(value, 'wallets')
  const member = object(
    object(object(data.relationships, 'wallet relationships').member, 'wallet member').data,
    'wallet member data',
  )
  return {
    id: string(data.id, 'wallet id'),
    memberId: string(member.id, 'wallet member id'),
    balance: integer(object(data.attributes, 'wallet attributes').balance, 'wallet balance'),
  }
}

function parseMember(value: unknown, included: Map<string, Wallet>): Member {
  const data = resource(value, 'members')
  const attributes = object(data.attributes, 'member attributes')
  const walletIds = array(
    object(object(data.relationships, 'member relationships').wallets, 'member wallets').data,
    'member wallets data',
  ).map((ref) => string(object(ref, 'wallet reference').id, 'wallet reference id'))

  return {
    id: string(data.id, 'member id'),
    name: string(attributes.name, 'member name'),
    email: string(attributes.email, 'member email'),
    wallets: walletIds.map((id) => {
      const wallet = included.get(id)
      if (!wallet) throw new FormatProblem(`wallet ${id} is not included`)
      return wallet
    }),
  }
}

function includedWallets(document: Json): Map<string, Wallet> {
  const included = document.included === undefined ? [] : array(document.included, 'included')
  const wallets = included
    .filter((entry) => object(entry, 'included resource').type === 'wallets')
    .map(parseWallet)
  return new Map(wallets.map((wallet) => [wallet.id, wallet]))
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

function parseCollection<T>(document: Json, parseItem: (value: unknown) => T): Collection<T> {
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

export function parseMemberDocument(body: unknown): Member {
  const document = object(body, 'document')
  return parseMember(document.data, includedWallets(document))
}

export function parseMemberCollection(body: unknown): Collection<Member> {
  const document = object(body, 'document')
  const included = includedWallets(document)
  return parseCollection(document, (value) => parseMember(value, included))
}

export function parseWalletCollection(body: unknown): Collection<Wallet> {
  return parseCollection(object(body, 'document'), parseWallet)
}

export function parseHealthDocument(body: unknown): Health {
  const meta = object(object(body, 'document').meta, 'meta')
  return { status: string(meta.status, 'meta.status') }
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
