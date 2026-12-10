/** The imports' documents: a partner's uploaded files, their progress, and their rows (API D68). */

import type { Collection, Import, ImportRow } from '../types.ts'
import { IMPORT_ROW_STATUSES, IMPORT_STATUSES } from '../types.ts'
import { integer, nullableString, object, oneOf, parseCollection, resource, string } from './shared.ts'

function parseImportResource(value: unknown): Import {
  const data = resource(value, 'imports')
  const attributes = object(data.attributes, 'import attributes')
  return {
    id: string(data.id, 'import id'),
    status: oneOf(IMPORT_STATUSES, attributes.status, 'import status'),
    totalRows: integer(attributes.totalRows, 'import totalRows'),
    pendingRows: integer(attributes.pendingRows, 'import pendingRows'),
    appliedRows: integer(attributes.appliedRows, 'import appliedRows'),
    failedRows: integer(attributes.failedRows, 'import failedRows'),
    insertedAt: string(attributes.insertedAt, 'import insertedAt'),
  }
}

export function parseImportDocument(body: unknown): Import {
  return parseImportResource(object(body, 'document').data)
}

/** The partner's imports, newest first, a page at a time. */
export function parseImportCollection(body: unknown): Collection<Import> {
  return parseCollection(object(body, 'document'), parseImportResource)
}

function parseImportRowResource(value: unknown): ImportRow {
  const resourceData = resource(value, 'importRows')
  const attributes = object(resourceData.attributes, 'import row attributes')
  const data = object(attributes.data, 'import row data')
  const row = {
    id: string(resourceData.id, 'import row id'),
    line: integer(attributes.line, 'import row line'),
    customerReference: string(attributes.customerReference, 'import row customerReference'),
    status: oneOf(IMPORT_ROW_STATUSES, attributes.status, 'import row status'),
    reason: nullableString(attributes.reason, 'import row reason'),
    transactionId: nullableString(attributes.transactionId, 'import row transactionId'),
  }
  const record = oneOf(['customer', 'operation'], attributes.record, 'import row record')

  if (record === 'customer') {
    return {
      ...row,
      record,
      data: {
        name: nullableString(data.name, 'import row name'),
        email: nullableString(data.email, 'import row email'),
      },
    }
  }
  return {
    ...row,
    record,
    data: {
      operationId: string(data.operationId, 'import row operationId'),
      type: oneOf(['earn', 'redeem'], data.type, 'import row type'),
      currency: string(data.currency, 'import row currency'),
      amount: integer(data.amount, 'import row amount'),
      externalReference: nullableString(data.externalReference, 'import row externalReference'),
    },
  }
}

/** An import's rows, in the order of its file, a page at a time. */
export function parseImportRowCollection(body: unknown): Collection<ImportRow> {
  return parseCollection(object(body, 'document'), parseImportRowResource)
}
