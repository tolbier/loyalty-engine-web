/**
 * The operator's documents: the platform's summary, the reconciliation, the
 * audit log, every partner and member, and the operators.
 */

import type {
  AuditDetails,
  AuditEntry,
  Collection,
  Enrolment,
  Operator,
  OperatorMember,
  OperatorPartner,
  PlatformSummary,
  Program,
  Reconciliation,
  Wallet,
} from '../types.ts'
import {
  AUDIT_ACTIONS,
  AUDIT_ACTOR_TYPES,
  AUDIT_SUBJECT_TYPES,
  DISCREPANCY_KINDS,
  OPERATOR_STATUSES,
} from '../types.ts'
import { includedWallets, parseProgram, parseProgramActivity } from './ledger.ts'
import {
  array,
  boolean,
  FormatProblem,
  includedResources,
  integer,
  type Json,
  nullableString,
  object,
  oneOf,
  parseCollection,
  resource,
  string,
} from './shared.ts'

function parseOperator(value: unknown): Operator {
  const data = resource(value, 'users')
  const attributes = object(data.attributes, 'operator attributes')
  return {
    id: string(data.id, 'operator id'),
    email: string(attributes.email, 'operator email'),
    status: oneOf(OPERATOR_STATUSES, attributes.status, 'operator status'),
    lastSignedInAt: nullableString(attributes.lastSignedInAt, 'operator lastSignedInAt'),
    insertedAt: string(attributes.insertedAt, 'operator insertedAt'),
  }
}

/** The operators, oldest first (API D64). */
export function parseOperatorList(body: unknown): Operator[] {
  return array(object(body, 'document').data, 'data').map(parseOperator)
}

/** An invited operator (API D64). */
export function parseOperatorDocument(body: unknown): Operator {
  return parseOperator(object(body, 'document').data)
}

/** The platform's summary for the operator (API D53). */
export function parsePlatformSummaryDocument(body: unknown): PlatformSummary {
  const data = resource(object(body, 'document').data, 'platformSummaries')
  const attributes = object(data.attributes, 'summary attributes')
  return {
    partnerCount: integer(attributes.partnerCount, 'summary partnerCount'),
    memberCount: integer(attributes.memberCount, 'summary memberCount'),
    programs: array(attributes.programs, 'summary programs').map((value) => {
      const program = object(value, 'platform program')
      return {
        partnerId: string(program.partnerId, 'platform program partnerId'),
        partnerName: string(program.partnerName, 'platform program partnerName'),
        ...parseProgramActivity(program),
      }
    }),
  }
}

const SUBJECT_TYPES = ['transactions', 'accounts'] as const

/** The ledger's reconciliation for the operator (API D55). */
export function parseReconciliationDocument(body: unknown): Reconciliation {
  const data = resource(object(body, 'document').data, 'reconciliations')
  const attributes = object(data.attributes, 'reconciliation attributes')
  if (typeof attributes.reconciled !== 'boolean') {
    throw new FormatProblem('reconciliation reconciled is not a boolean')
  }
  return {
    reconciled: attributes.reconciled,
    discrepancies: array(attributes.discrepancies, 'reconciliation discrepancies').map((value) => {
      const discrepancy = object(value, 'discrepancy')
      const subject = object(discrepancy.subject, 'discrepancy subject')
      return {
        kind: oneOf(DISCREPANCY_KINDS, discrepancy.kind, 'discrepancy kind'),
        subject: {
          type: oneOf(SUBJECT_TYPES, subject.type, 'discrepancy subject type'),
          id: nullableString(subject.id, 'discrepancy subject id'),
        },
        currency: nullableString(discrepancy.currency, 'discrepancy currency'),
        expected: integer(discrepancy.expected, 'discrepancy expected'),
        actual: integer(discrepancy.actual, 'discrepancy actual'),
      }
    }),
  }
}

function parseAuditEntry(value: unknown): AuditEntry {
  const data = resource(value, 'auditEntries')
  const attributes = object(data.attributes, 'audit entry attributes')
  const actor = object(attributes.actor, 'audit entry actor')
  const subject = object(attributes.subject, 'audit entry subject')
  const partner = attributes.partner === null ? null : object(attributes.partner, 'audit entry partner')
  return {
    id: string(data.id, 'audit entry id'),
    action: oneOf(AUDIT_ACTIONS, attributes.action, 'audit entry action'),
    occurredAt: string(attributes.occurredAt, 'audit entry occurredAt'),
    actor: {
      type: oneOf(AUDIT_ACTOR_TYPES, actor.type, 'audit entry actor type'),
      id: nullableString(actor.id, 'audit entry actor id'),
      label: string(actor.label, 'audit entry actor label'),
    },
    partner: partner && {
      id: string(partner.id, 'audit entry partner id'),
      name: nullableString(partner.name, 'audit entry partner name'),
    },
    subject: {
      type: oneOf(AUDIT_SUBJECT_TYPES, subject.type, 'audit entry subject type'),
      id: string(subject.id, 'audit entry subject id'),
    },
    details: parseAuditDetails(object(attributes.details, 'audit entry details')),
  }
}

// Keeps only the fields an entry's details name, each checked when present.
function parseAuditDetails(details: Json): AuditDetails {
  const parsed: AuditDetails = {}
  const text = (key: string) =>
    details[key] === undefined ? undefined : string(details[key], `audit entry details.${key}`)
  if (details.member !== undefined) {
    const member = object(details.member, 'audit entry details.member')
    parsed.member = {
      id: string(member.id, 'audit entry details.member.id'),
      email: string(member.email, 'audit entry details.member.email'),
    }
  }
  if (details.totalRows !== undefined)
    parsed.totalRows = integer(details.totalRows, 'audit entry details.totalRows')
  if (details.amount !== undefined) parsed.amount = integer(details.amount, 'audit entry details.amount')
  for (const key of [
    'currency',
    'program',
    'reversedTransactionId',
    'customerReference',
    'name',
    'previousName',
    'partner',
    'email',
    'url',
    'eventId',
  ] as const) {
    const value = text(key)
    if (value !== undefined) parsed[key] = value
  }
  if (details.allowedIps !== undefined)
    parsed.allowedIps = array(details.allowedIps, 'audit entry details.allowedIps').map((range) =>
      string(range, 'audit entry details.allowedIps[]'),
    )
  if (details.enabled !== undefined) parsed.enabled = boolean(details.enabled, 'audit entry details.enabled')
  return parsed
}

/** A page of the audit log for the operator (API D57). */
export function parseAuditEntryCollection(body: unknown): Collection<AuditEntry> {
  return parseCollection(object(body, 'document'), parseAuditEntry)
}

/** A partner with its programs, from the `programs` resources the document includes. */
function parseOperatorPartner(value: unknown, programs: Map<string, Program>): OperatorPartner {
  const data = resource(value, 'partners')
  const attributes = object(data.attributes, 'partner attributes')
  const programIds = array(
    object(object(data.relationships, 'partner relationships').programs, 'partner programs').data,
    'partner programs data',
  ).map((ref) => string(object(ref, 'program reference').id, 'program reference id'))

  return {
    id: string(data.id, 'partner id'),
    name: string(attributes.name, 'partner name'),
    memberCount: integer(attributes.memberCount, 'partner memberCount'),
    programs: programIds.map((id) => {
      const program = programs.get(id)
      if (!program) throw new FormatProblem(`program ${id} is not included`)
      return program
    }),
  }
}

function includedPrograms(document: Json): Map<string, Program> {
  const programs = includedResources(document)
    .filter((entry) => entry.type === 'programs')
    .map(parseProgram)
  return new Map(programs.map((program) => [program.id, program]))
}

export function parseOperatorPartnerDocument(body: unknown): OperatorPartner {
  const document = object(body, 'document')
  return parseOperatorPartner(document.data, includedPrograms(document))
}

export function parseOperatorPartnerCollection(body: unknown): Collection<OperatorPartner> {
  const document = object(body, 'document')
  const programs = includedPrograms(document)
  return parseCollection(document, (value) => parseOperatorPartner(value, programs))
}

function parseEnrolment(value: unknown): Enrolment {
  const enrolment = object(value, 'enrolment')
  return {
    partnerId: string(enrolment.partnerId, 'enrolment partnerId'),
    partnerName: nullableString(enrolment.partnerName, 'enrolment partnerName'),
    customerReference: string(enrolment.customerReference, 'enrolment customerReference'),
    name: string(enrolment.name, 'enrolment name'),
  }
}

function parseOperatorMember(value: unknown, wallets: Map<string, Wallet>): OperatorMember {
  const data = resource(value, 'members')
  const attributes = object(data.attributes, 'member attributes')
  const walletIds = array(
    object(object(data.relationships, 'member relationships').wallets, 'member wallets').data,
    'member wallets data',
  ).map((ref) => string(object(ref, 'wallet reference').id, 'wallet reference id'))

  return {
    id: string(data.id, 'member id'),
    email: string(attributes.email, 'member email'),
    enrolments: array(attributes.enrolments, 'member enrolments').map(parseEnrolment),
    wallets: walletIds.map((id) => {
      const wallet = wallets.get(id)
      if (!wallet) throw new FormatProblem(`wallet ${id} is not included`)
      return wallet
    }),
  }
}

export function parseOperatorMemberDocument(body: unknown): OperatorMember {
  const document = object(body, 'document')
  return parseOperatorMember(document.data, includedWallets(document))
}

export function parseOperatorMemberCollection(body: unknown): Collection<OperatorMember> {
  const document = object(body, 'document')
  const wallets = includedWallets(document)
  return parseCollection(document, (value) => parseOperatorMember(value, wallets))
}
