import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type ChangeEvent, type FormEvent, useRef, useState } from 'react'
import { Link } from 'react-router'
import { ApiError } from '../api/errors.ts'
import type { Collection, Import, Page, Program } from '../api/types.ts'
import { usePartnerKeys } from '../queries/partnerScope.tsx'
import { type GetSettings, useSettings } from '../queries/settings.ts'
import { describeError } from './describeError.ts'
import { importExample } from './importExample.ts'
import { formatNumber } from './numbers.ts'
import { PageLayout } from './PageLayout.tsx'
import { Pagination } from './Pagination.tsx'
import { TableScroll } from './TableScroll.tsx'
import { formatTime } from './time.ts'

type Props = {
  uploadImport: (file: File) => Promise<Import>
  listImports: (page?: Page) => Promise<Collection<Import>>
  listPrograms: () => Promise<Collection<Program>>
  /** The API's limits, which a file must keep to (API D71). */
  getSettings: GetSettings
  page: Page | undefined
  onPageChange: (page: Page) => void
  /** A file was accepted, so its import is the first of the first page. */
  onUploaded: () => void
}

const STATUS_LABELS: Record<Import['status'], string> = {
  processing: 'Processing',
  completed: 'Completed',
}

/**
 * The partner's imports (API D68): the upload of a JSON Lines file of its
 * customers and operations, which the API applies in the background, and the
 * files uploaded, newest first, with their progress, each opening its own page.
 */
export function Imports(props: Props) {
  const { uploadImport, listImports, listPrograms, getSettings, page, onPageChange, onUploaded } = props

  return (
    <section aria-labelledby="imports-heading">
      <h2 id="imports-heading">Imports</h2>
      <p>Upload a file of your customers and their operations, to apply them all at once.</p>
      <PageLayout
        side={
          <>
            <UploadForm uploadImport={uploadImport} getSettings={getSettings} onUploaded={onUploaded} />
            <FileHelp listPrograms={listPrograms} />
          </>
        }
      >
        <ImportList listImports={listImports} page={page} onPageChange={onPageChange} />
      </PageLayout>
    </section>
  )
}

/** Why the file was not accepted: what is wrong with it, or why it could not be sent. */
function uploadError(error: unknown): string {
  const detail = error instanceof ApiError && [413, 422].includes(error.status) && error.errors[0]?.detail
  return detail ? `The file was rejected: ${detail}.` : `Could not upload the file: ${describeError(error)}.`
}

const rowCount = (n: number) => `${formatNumber(n)} ${n === 1 ? 'row' : 'rows'}`

/** A size in bytes as the hint writes it: in MB when whole, such as "10 MB". */
function formatBytes(bytes: number): string {
  return bytes % 1_000_000 === 0 ? `${formatNumber(bytes / 1_000_000)} MB` : `${formatNumber(bytes)} bytes`
}

type UploadFormProps = Pick<Props, 'uploadImport' | 'getSettings' | 'onUploaded'>

/**
 * Sends a file, which the API accepts or rejects whole; uploading one again
 * applies nothing twice. A file over the API's size is rejected before it is
 * sent; until the limits load, or if they fail, the API checks it alone.
 */
function UploadForm({ uploadImport, getSettings, onUploaded }: UploadFormProps) {
  const limits = useSettings(getSettings).data?.imports
  const queryClient = useQueryClient()
  const keys = usePartnerKeys()
  const input = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const upload = useMutation({
    mutationFn: (chosen: File) => uploadImport(chosen),
    // The field is emptied even after a rejection: choosing the same file, once
    // corrected, would otherwise be no change for the browser.
    onSettled: () => {
      setFile(null)
      if (input.current) input.current.value = ''
    },
    onSuccess: () => {
      onUploaded()
      return queryClient.invalidateQueries({ queryKey: keys.imports.all })
    },
  })

  function choose(event: ChangeEvent<HTMLInputElement>) {
    setFile(event.target.files?.[0] ?? null)
    setFileError(null)
    upload.reset()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (upload.isPending) return
    if (!file) return setFileError('Choose a file.')
    if (limits && file.size > limits.maxBytes)
      return setFileError(`The file is over ${formatBytes(limits.maxBytes)}.`)
    setFileError(null)
    upload.mutate(file)
  }

  return (
    <section aria-labelledby="upload-heading">
      <h3 id="upload-heading">Upload a file</h3>
      <form onSubmit={submit} noValidate aria-labelledby="upload-heading">
        <p>
          <label htmlFor="import-file">File</label>{' '}
          <input
            ref={input}
            id="import-file"
            type="file"
            accept=".jsonl,.ndjson,application/jsonl"
            disabled={upload.isPending}
            onChange={choose}
            aria-invalid={fileError ? true : undefined}
            aria-describedby={fileError ? 'import-file-error' : 'import-file-hint'}
          />{' '}
          {fileError ? (
            <span className="field-error" id="import-file-error">
              {fileError}
            </span>
          ) : (
            <span className="muted" id="import-file-hint">
              {limits
                ? `JSON Lines, up to ${formatBytes(limits.maxBytes)} and ${formatNumber(limits.maxLines)} lines.`
                : 'JSON Lines.'}
            </span>
          )}
        </p>
        <button type="submit" disabled={upload.isPending}>
          {upload.isPending ? 'Uploading…' : 'Upload'}
        </button>
      </form>
      {upload.isError && <p role="alert">{uploadError(upload.error)}</p>}
      {upload.isSuccess && (
        <p role="status">
          Uploaded {upload.variables.name}, with {rowCount(upload.data.totalRows)}. They are applied in the
          background. <Link to={upload.data.id}>See its progress</Link>
        </p>
      )}
    </section>
  )
}

type FileHelpProps = Pick<Props, 'listPrograms'>

/** What a file holds, with an example in the currency of the partner's first program. */
function FileHelp({ listPrograms }: FileHelpProps) {
  const keys = usePartnerKeys()
  const programs = useQuery({ queryKey: keys.programs, queryFn: listPrograms })
  const example = importExample(programs.data?.items[0]?.currency ?? 'POINTS')

  return (
    <section aria-labelledby="import-file-heading">
      <h3 id="import-file-heading">The file</h3>
      <p>
        One JSON object per line: first the customers, enrolled or renamed, and then the points they earn and
        redeem. Uploading an operation again, with the same operationId, moves no points twice.
      </p>
      {!programs.isPending && (
        <p>
          <a
            href={`data:application/jsonl;charset=utf-8,${encodeURIComponent(example)}`}
            download="import-example.jsonl"
          >
            Download an example
          </a>
        </p>
      )}
    </section>
  )
}

type ImportListProps = Pick<Props, 'listImports' | 'page' | 'onPageChange'>

/** The imports, newest first, a page at a time, with how many of their rows were applied or failed. */
function ImportList({ listImports, page, onPageChange }: ImportListProps) {
  const keys = usePartnerKeys()
  const imports = useQuery({ queryKey: keys.imports.page(page), queryFn: () => listImports(page) })

  return (
    <section aria-labelledby="uploaded-heading">
      <h3 id="uploaded-heading">Uploaded files</h3>
      <p>
        <button type="button" onClick={() => imports.refetch()}>
          Refresh
        </button>
      </p>
      {imports.isPending && <p>Loading imports…</p>}
      {imports.isError && <p role="alert">Could not load the imports: {describeError(imports.error)}.</p>}
      {imports.isSuccess &&
        (imports.data.items.length === 0 ? (
          <p className="empty-state">No imports yet.</p>
        ) : (
          <>
            <TableScroll label="Imports">
              <table aria-label="Imports">
                <thead>
                  <tr>
                    <th scope="col">Uploaded</th>
                    <th scope="col">Status</th>
                    <th scope="col" className="num">
                      Rows
                    </th>
                    <th scope="col" className="num">
                      Applied
                    </th>
                    <th scope="col" className="num">
                      Failed
                    </th>
                    <th scope="col" className="num">
                      Pending
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {imports.data.items.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <Link to={item.id}>{formatTime(item.insertedAt)}</Link>
                      </td>
                      <td>{STATUS_LABELS[item.status]}</td>
                      <td className="num">{formatNumber(item.totalRows)}</td>
                      <td className="num">{formatNumber(item.appliedRows)}</td>
                      <td className="num">{formatNumber(item.failedRows)}</td>
                      <td className="num">{formatNumber(item.pendingRows)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableScroll>
            <Pagination
              label="Import pages"
              pages={imports.data.pages}
              total={imports.data.total}
              noun={['import', 'imports']}
              onPage={onPageChange}
            />
          </>
        ))}
    </section>
  )
}
