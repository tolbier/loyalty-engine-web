import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { ApiError } from '../api/errors.ts'
import type { Collection, Import, ImportRow, ImportRowStatus, Page } from '../api/types.ts'
import { usePartnerKeys } from '../queries/partnerScope.tsx'
import { type GetSettings, largestPage, useLoadSettings } from '../queries/settings.ts'
import { describeError } from './describeError.ts'
import { failedRowsFile, reasonText, rowDetails, rowKind } from './importRows.ts'
import { Pagination } from './Pagination.tsx'
import { Stats } from './Stats.tsx'
import { saveFile } from './saveFile.ts'
import { TableScroll } from './TableScroll.tsx'
import { formatTime } from './time.ts'

/** Which rows to show: every one, or those of a status. */
export type RowFilter = 'all' | ImportRowStatus

type Props = {
  importId: string
  getImport: (id: string) => Promise<Import>
  listImportRows: (id: string, status?: ImportRowStatus, page?: Page) => Promise<Collection<ImportRow>>
  /** The API's limits, whose largest page downloads the failed rows in fewest requests (API D71). */
  getSettings: GetSettings
  /** The rows chosen; until then, the failed ones when there are any, and otherwise all. */
  filter: RowFilter | undefined
  page: Page | undefined
  onChange: (filter: RowFilter, page: Page | undefined) => void
  onBack: () => void
}

/** How often the progress of an import that has not ended is read again, in milliseconds. */
const REFRESH_INTERVAL = 2_000

const STATUS_LABELS: Record<ImportRowStatus, string> = {
  pending: 'Pending',
  applied: 'Applied',
  failed: 'Failed',
}

/**
 * One import of the partner (API D68): its totals, refreshed until it ends,
 * and what each of its rows did.
 */
export function ImportDetails(props: Props) {
  const { importId, getImport, onBack } = props
  const keys = usePartnerKeys().imports
  const details = useQuery({
    queryKey: keys.one(importId),
    queryFn: () => getImport(importId),
    refetchInterval: ({ state }) => state.data?.status === 'processing' && REFRESH_INTERVAL,
  })
  const notFound = details.error instanceof ApiError && details.error.status === 404

  return (
    <section>
      <button type="button" onClick={onBack}>
        Back to imports
      </button>
      {details.isPending && <p>Loading import…</p>}
      {notFound && <p role="alert">Import not found.</p>}
      {details.isError && !notFound && (
        <p role="alert">Could not load the import: {describeError(details.error)}.</p>
      )}
      {details.data && (
        <>
          <h2>Import of {formatTime(details.data.insertedAt)}</h2>
          <p>
            {details.data.status === 'processing'
              ? 'Processing. This page refreshes until it ends.'
              : 'Completed.'}
          </p>
          <Stats
            label="Totals"
            items={[
              { label: 'Rows', value: details.data.totalRows },
              { label: 'Applied', value: details.data.appliedRows },
              { label: 'Failed', value: details.data.failedRows },
              { label: 'Pending', value: details.data.pendingRows },
            ]}
          />
          <Rows key={importId} {...props} details={details.data} />
        </>
      )}
    </section>
  )
}

type RowsProps = Props & { details: Import }

/** The import's rows, of a status or all, a page at a time, and the download of the failed ones. */
function Rows({ importId, details, listImportRows, getSettings, filter, page, onChange }: RowsProps) {
  const queryClient = useQueryClient()
  const keys = usePartnerKeys().imports
  // Chosen once, so the rows on screen do not change when one fails later.
  const [initial] = useState<RowFilter>(details.failedRows > 0 ? 'failed' : 'all')
  const shown = filter ?? initial
  const status = shown === 'all' ? undefined : shown
  const rows = useQuery({
    queryKey: keys.rows(importId, status, page),
    queryFn: () => listImportRows(importId, status, page),
  })

  // The rows are read again when the import has advanced.
  const settled = details.appliedRows + details.failedRows
  const seen = useRef(settled)
  useEffect(() => {
    if (seen.current === settled) return
    seen.current = settled
    queryClient.invalidateQueries({ queryKey: keys.allRows(importId) })
  }, [settled, queryClient, keys, importId])

  return (
    <section aria-labelledby="import-rows-heading">
      <h3 id="import-rows-heading">Rows</h3>
      <div className="inline-filters">
        <p>
          <label htmlFor="import-row-status">Status</label>{' '}
          <select
            id="import-row-status"
            value={shown}
            onChange={(event) => onChange(event.target.value as RowFilter, undefined)}
          >
            <option value="all">All rows</option>
            {Object.entries(STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          {/* Until the import ends more rows may fail, which would leave the file incomplete. */}
          {details.status === 'completed' && details.failedRows > 0 && (
            <DownloadFailed importId={importId} listImportRows={listImportRows} getSettings={getSettings} />
          )}
        </p>
      </div>
      {rows.isPending && <p>Loading rows…</p>}
      {rows.isError && <p role="alert">Could not load the rows: {describeError(rows.error)}.</p>}
      {rows.isSuccess && (
        <>
          {rows.data.items.length === 0 ? (
            <p className="empty-state">No rows with this status.</p>
          ) : (
            <RowTable rows={rows.data.items} />
          )}
          <Pagination
            label="Row pages"
            pages={rows.data.pages}
            total={rows.data.total}
            noun={['row', 'rows']}
            onPage={(next) => onChange(shown, next)}
          />
        </>
      )}
    </section>
  )
}

function RowTable({ rows }: { rows: ImportRow[] }) {
  return (
    <TableScroll label="Rows">
      <table aria-label="Rows">
        <thead>
          <tr>
            <th scope="col" className="num">
              Line
            </th>
            <th scope="col">Customer</th>
            <th scope="col">Operation</th>
            <th scope="col">Details</th>
            <th scope="col">Status</th>
            <th scope="col">Result</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td className="num">{row.line}</td>
              <td>{row.customerReference}</td>
              <td>{rowKind(row)}</td>
              <td>{rowDetails(row)}</td>
              <td>{STATUS_LABELS[row.status]}</td>
              <td className="wrap import-result">
                {row.reason !== null && reasonText(row.reason)}
                {row.transactionId !== null && `Transaction ${row.transactionId}`}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableScroll>
  )
}

type DownloadFailedProps = Pick<Props, 'importId' | 'listImportRows' | 'getSettings'>

/** Downloads every failed row, a page after another, as a file to correct and upload again. */
function DownloadFailed({ importId, listImportRows, getSettings }: DownloadFailedProps) {
  const loadSettings = useLoadSettings(getSettings)
  const download = useMutation({
    mutationFn: async () => {
      const rows: ImportRow[] = []
      let page: Page | null = largestPage(await loadSettings())
      while (page) {
        const { items, pages }: Collection<ImportRow> = await listImportRows(importId, 'failed', page)
        rows.push(...items)
        page = pages.next
      }
      saveFile('import-failed-rows.jsonl', failedRowsFile(rows))
    },
  })

  return (
    <>
      <button type="button" disabled={download.isPending} onClick={() => download.mutate()}>
        {download.isPending ? 'Downloading…' : 'Download failed rows'}
      </button>
      {download.isError && (
        <span role="alert">Could not download the failed rows: {describeError(download.error)}.</span>
      )}
    </>
  )
}
