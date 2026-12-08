/**
 * The ledger's documents: programs, members and their wallets, transactions,
 * and the partner's activity.
 */

import type {
  Account,
  Activity,
  Collection,
  Entry,
  Member,
  PartnerTransaction,
  Program,
  ProgramActivity,
  Transaction,
  Wallet,
} from '../types.ts'
import {
  array,
  FormatProblem,
  type Included,
  includedResources,
  integer,
  type Json,
  nullableString,
  object,
  parseCollection,
  resource,
  string,
} from './shared.ts'

function parseAccount(value: unknown): Account {
  const attributes = object(resource(value, 'accounts').attributes, 'account attributes')
  return {
    currency: string(attributes.currency, 'account currency'),
    balance: integer(attributes.balance, 'account balance'),
  }
}

function includedAccounts(included: Included): Map<string, Account> {
  return new Map(
    included
      .filter((entry) => entry.type === 'accounts')
      .map((entry) => [string(entry.id, 'account id'), parseAccount(entry)]),
  )
}

/** A wallet with its balances, from the `accounts` resources the document includes. */
function parseWallet(value: unknown, accounts: Map<string, Account>): Wallet {
  const data = resource(value, 'wallets')
  const relationships = object(data.relationships, 'wallet relationships')
  const member = object(object(relationships.member, 'wallet member').data, 'wallet member data')
  const accountIds = array(
    object(relationships.accounts, 'wallet accounts').data,
    'wallet accounts data',
  ).map((ref) => string(object(ref, 'account reference').id, 'account reference id'))

  return {
    id: string(data.id, 'wallet id'),
    memberId: string(member.id, 'wallet member id'),
    accounts: accountIds.map((id) => {
      const account = accounts.get(id)
      if (!account) throw new FormatProblem(`account ${id} is not included`)
      return account
    }),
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

export function includedWallets(document: Json): Map<string, Wallet> {
  const included = includedResources(document)
  const accounts = includedAccounts(included)
  const wallets = included
    .filter((entry) => entry.type === 'wallets')
    .map((entry) => parseWallet(entry, accounts))
  return new Map(wallets.map((wallet) => [wallet.id, wallet]))
}

export function parseProgram(value: unknown): Program {
  const data = resource(value, 'programs')
  const attributes = object(data.attributes, 'program attributes')
  return {
    id: string(data.id, 'program id'),
    name: string(attributes.name, 'program name'),
    currency: string(attributes.currency, 'program currency'),
  }
}

export function parseProgramCollection(body: unknown): Collection<Program> {
  return parseCollection(object(body, 'document'), parseProgram)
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
  const document = object(body, 'document')
  const accounts = includedAccounts(includedResources(document))
  return parseCollection(document, (value) => parseWallet(value, accounts))
}

const TRANSACTION_KINDS = ['earn', 'redeem', 'reversal'] as const

function parseEntry(value: unknown): Entry {
  const entry = object(value, 'entry')
  return {
    account: string(entry.account, 'entry account'),
    amount: integer(entry.amount, 'entry amount'),
    currency: string(entry.currency, 'entry currency'),
  }
}

/** A transaction, with the member accounts it touched, from the document's `included`. */
function parseTransaction(value: unknown, accounts: Map<string, Account>): Transaction {
  const data = resource(value, 'transactions')
  const attributes = object(data.attributes, 'transaction attributes')
  const relationships = object(data.relationships, 'transaction relationships')
  const kind = TRANSACTION_KINDS.find((known) => known === attributes.kind)
  if (!kind) throw new FormatProblem('transaction kind is unknown')

  const accountIds = array(
    object(relationships.accounts, 'transaction accounts').data,
    'transaction accounts data',
  ).map((ref) => string(object(ref, 'account reference').id, 'account reference id'))
  const reverses = object(relationships.reverses, 'transaction reverses').data
  const entries = array(attributes.entries, 'transaction entries').map(parseEntry)

  return {
    id: string(data.id, 'transaction id'),
    kind,
    externalReference: nullableString(attributes.externalReference, 'transaction externalReference'),
    reason: nullableString(attributes.reason, 'transaction reason'),
    insertedAt: string(attributes.insertedAt, 'transaction insertedAt'),
    entries,
    accounts: accountIds.map((id) => {
      const account = accounts.get(id)
      if (!account) throw new FormatProblem(`account ${id} is not included`)
      return account
    }),
    points: entries
      .filter((entry) => accountIds.includes(entry.account))
      .map(({ amount, currency }) => ({ amount, currency })),
    reverses:
      reverses === null
        ? null
        : string(object(reverses, 'reversed transaction').id, 'reversed transaction id'),
  }
}

export function parseTransactionDocument(body: unknown): Transaction {
  const document = object(body, 'document')
  return parseTransaction(document.data, includedAccounts(includedResources(document)))
}

export function parseTransactionCollection(body: unknown): Collection<Transaction> {
  const document = object(body, 'document')
  const accounts = includedAccounts(includedResources(document))
  return parseCollection(document, (value) => parseTransaction(value, accounts))
}

export function parseProgramActivity(value: unknown): ProgramActivity {
  const program = object(value, 'program activity')
  return {
    name: string(program.name, 'program activity name'),
    currency: string(program.currency, 'program activity currency'),
    earned: integer(program.earned, 'program activity earned'),
    redeemed: integer(program.redeemed, 'program activity redeemed'),
    outstanding: integer(program.outstanding, 'program activity outstanding'),
  }
}

/** The member of each included account, through its included wallet (API D50). */
function membersByAccount(included: Included): Map<string, string> {
  const memberByWallet = new Map(
    included
      .filter((entry) => entry.type === 'wallets')
      .map((entry) => {
        const member = object(
          object(object(entry.relationships, 'wallet relationships').member, 'wallet member').data,
          'wallet member data',
        )
        return [string(entry.id, 'wallet id'), string(member.id, 'wallet member id')] as const
      }),
  )
  const members = new Map<string, string>()
  for (const entry of included.filter((resource) => resource.type === 'accounts')) {
    const wallet = object(
      object(object(entry.relationships, 'account relationships').wallet, 'account wallet').data,
      'account wallet data',
    )
    const member = memberByWallet.get(string(wallet.id, 'account wallet id'))
    if (member) members.set(string(entry.id, 'account id'), member)
  }
  return members
}

export function parseActivityDocument(body: unknown): Activity {
  const data = resource(object(body, 'document').data, 'activities')
  const attributes = object(data.attributes, 'activity attributes')

  return {
    memberCount: integer(attributes.memberCount, 'activity memberCount'),
    programs: array(attributes.programs, 'activity programs').map(parseProgramActivity),
  }
}

/**
 * The partner's transactions, each with the member of the accounts it touched,
 * named as the partner enrolled them (API steps 7.26 and 7.27).
 */
export function parsePartnerTransactionCollection(body: unknown): Collection<PartnerTransaction> {
  const document = object(body, 'document')
  const included = includedResources(document)
  const accounts = includedAccounts(included)
  const members = membersByAccount(included)
  const enrolled = new Map(
    included
      .filter((entry) => entry.type === 'members')
      .map((entry) => {
        const attributes = object(entry.attributes, 'member attributes')
        const id = string(entry.id, 'member id')
        const member = {
          id,
          customerReference: string(attributes.customerReference, 'member customerReference'),
          name: string(attributes.name, 'member name'),
        }
        return [id, member] as const
      }),
  )

  return parseCollection(document, (value) => {
    const accountIds = array(
      object(
        object(object(value, 'transaction').relationships, 'transaction relationships').accounts,
        'transaction accounts',
      ).data,
      'transaction accounts data',
    ).map((ref) => string(object(ref, 'account reference').id, 'account reference id'))
    const memberId = accountIds.map((accountId) => members.get(accountId)).find((m) => m !== undefined)
    const member = memberId === undefined ? undefined : enrolled.get(memberId)
    if (memberId !== undefined && !member) throw new FormatProblem(`member ${memberId} is not included`)
    return { ...parseTransaction(value, accounts), member: member ?? null }
  })
}
