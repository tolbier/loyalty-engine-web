/**
 * The member's own documents (API D67): their balances in every program and
 * their movements, which name the partner and program and nothing else of it.
 */

import type { Collection, MemberAccount, MemberMovement } from '../types.ts'
import { array, integer, nullableString, object, oneOf, parseCollection, resource, string } from './shared.ts'

const MOVEMENT_KINDS = ['earn', 'redeem', 'reversal'] as const

function parseMemberAccount(value: unknown): MemberAccount {
  const attributes = object(resource(value, 'memberAccounts').attributes, 'member account attributes')
  return {
    partnerName: string(attributes.partnerName, 'member account partnerName'),
    programName: string(attributes.programName, 'member account programName'),
    currency: string(attributes.currency, 'member account currency'),
    balance: integer(attributes.balance, 'member account balance'),
  }
}

function parseMemberMovement(value: unknown): MemberMovement {
  const data = resource(value, 'memberMovements')
  const attributes = object(data.attributes, 'member movement attributes')
  return {
    id: string(data.id, 'member movement id'),
    kind: oneOf(MOVEMENT_KINDS, attributes.kind, 'member movement kind'),
    amount: integer(attributes.amount, 'member movement amount'),
    partnerName: string(attributes.partnerName, 'member movement partnerName'),
    programName: string(attributes.programName, 'member movement programName'),
    currency: string(attributes.currency, 'member movement currency'),
    reason: nullableString(attributes.reason, 'member movement reason'),
    insertedAt: string(attributes.insertedAt, 'member movement insertedAt'),
  }
}

export function parseMemberAccountList(body: unknown): MemberAccount[] {
  return array(object(body, 'document').data, 'data').map(parseMemberAccount)
}

export function parseMemberMovementCollection(body: unknown): Collection<MemberMovement> {
  return parseCollection(object(body, 'document'), parseMemberMovement)
}
