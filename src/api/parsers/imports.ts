/** The imports' documents: a partner's uploaded files and their progress (API D68). */

import type { Collection, Import } from '../types.ts'
import { IMPORT_STATUSES } from '../types.ts'
import { integer, object, oneOf, parseCollection, resource, string } from './shared.ts'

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
