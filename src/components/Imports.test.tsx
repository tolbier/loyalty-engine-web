import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { ApiError, NetworkError } from '../api/errors.ts'
import type { Collection, Import, Page, Program } from '../api/types.ts'
import type { GetSettings } from '../queries/settings.ts'
import { renderWithQueries } from '../test/renderWithQueries.tsx'
import { defaultSettings, settingsOf } from '../test/settings.ts'
import { Imports } from './Imports.tsx'

const processing: Import = {
  id: 'i-1',
  status: 'processing',
  totalRows: 4,
  pendingRows: 1,
  appliedRows: 2,
  failedRows: 1,
  insertedAt: '2026-12-10T10:00:00Z',
}

const noPages = { first: null, prev: null, next: null, last: null }

const file = new File(['{"record":"customer"}\n'], 'customers.jsonl', { type: 'application/jsonl' })

const rejection = (status: number, code: string, detail: string) =>
  new ApiError(status, [{ status, code, title: 'Rejected', detail }])

function setup({
  imports = [processing],
  pages = noPages,
  programs = [{ id: 'pr-1', name: 'Acme Points', currency: 'ACME' }] as Program[],
  uploadError,
  getSettings = settingsOf(),
}: {
  imports?: Import[]
  pages?: Collection<Import>['pages']
  programs?: Program[]
  uploadError?: Error
  getSettings?: GetSettings
} = {}) {
  let shown = imports
  const uploadImport = vi.fn((_file: File) => {
    if (uploadError) return Promise.reject(uploadError)
    const uploaded: Import = {
      ...processing,
      id: 'i-2',
      totalRows: 7,
      pendingRows: 7,
      appliedRows: 0,
      failedRows: 0,
    }
    shown = [uploaded, ...shown]
    return Promise.resolve(uploaded)
  })
  const listImports = vi.fn((_page?: Page) => Promise.resolve({ items: shown, total: shown.length, pages }))
  const onPageChange = vi.fn()
  const onUploaded = vi.fn()
  renderWithQueries(
    <MemoryRouter>
      <Imports
        uploadImport={uploadImport}
        listImports={listImports}
        listPrograms={() => Promise.resolve({ items: programs, total: programs.length, pages: noPages })}
        getSettings={getSettings}
        page={undefined}
        onPageChange={onPageChange}
        onUploaded={onUploaded}
      />
    </MemoryRouter>,
  )
  return { user: userEvent.setup(), uploadImport, listImports, onPageChange, onUploaded }
}

const table = () => screen.findByRole('table', { name: 'Imports' })

const dataRows = async () =>
  within(await table())
    .getAllByRole('row')
    .slice(1)

async function upload(user: ReturnType<typeof userEvent.setup>, chosen = file) {
  await user.upload(screen.getByLabelText('File'), chosen)
  await user.click(screen.getByRole('button', { name: 'Upload' }))
}

describe('Imports', () => {
  it('[FE_10_1] lists the imports with their status and progress', async () => {
    setup()

    const [row] = await dataRows()
    const cells = within(row as HTMLElement)
      .getAllByRole('cell')
      .map((cell) => cell.textContent)
    expect(cells.slice(1)).toEqual(['Processing', '4', '2', '1', '1'])
  })

  it('[FE_10_1] says when there are no imports', async () => {
    setup({ imports: [] })

    expect(await screen.findByText('No imports yet.')).toBeInTheDocument()
  })

  it('[FE_10_1] goes to another page of the imports', async () => {
    const next = { number: 2, size: 20 }
    const { user, onPageChange } = setup({ pages: { ...noPages, next, last: next } })

    await table()
    await user.click(screen.getByRole('button', { name: 'Next page' }))

    expect(onPageChange).toHaveBeenCalledWith(next)
  })

  it('[FE_10_1] reads the progress again on Refresh', async () => {
    const { user, listImports } = setup()
    await table()

    await user.click(screen.getByRole('button', { name: 'Refresh' }))

    await waitFor(() => expect(listImports).toHaveBeenCalledTimes(2))
  })

  it('[FE_10_1] asks for a file before sending', async () => {
    const { user, uploadImport } = setup()

    await user.click(screen.getByRole('button', { name: 'Upload' }))

    expect(screen.getByText('Choose a file.')).toBeInTheDocument()
    expect(screen.getByLabelText('File')).toHaveAttribute('aria-invalid', 'true')
    expect(uploadImport).not.toHaveBeenCalled()
  })

  it('[FE_10_1] shows why the API rejects a file, until another is chosen', async () => {
    const { user, onUploaded } = setup({
      uploadError: rejection(422, 'invalid_field', 'line 3: amount is missing or has an invalid value'),
    })

    await upload(user)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The file was rejected: line 3: amount is missing or has an invalid value.',
    )
    expect(onUploaded).not.toHaveBeenCalled()

    await user.upload(screen.getByLabelText('File'), file)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('[FE_10_1] shows why a file that is too long is rejected', async () => {
    const { user } = setup({
      uploadError: rejection(413, 'too_many_lines', 'the file has over 50000 lines'),
    })

    await upload(user)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The file was rejected: the file has over 50000 lines.',
    )
  })

  it('[FE_10_1] tells another failure from a rejection', async () => {
    const { user } = setup({ uploadError: new NetworkError() })

    await upload(user)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not upload the file: the API could not be reached.',
    )
  })

  it("[FE_10_1] offers an example to download, in the partner's currency", async () => {
    setup()

    const link = await screen.findByRole('link', { name: 'Download an example' })
    expect(link).toHaveAttribute('download', 'import-example.jsonl')

    const href = link.getAttribute('href') ?? ''
    const lines = decodeURIComponent(href.slice(href.indexOf(',') + 1))
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line))
    expect(lines.map((line) => line.record)).toEqual(['customer', 'operation', 'operation'])
    expect(lines[1]).toMatchObject({ type: 'earn', currency: 'ACME', amount: 100 })
    expect(new Set(lines.map((line) => line.customerReference)).size).toBe(1)
  })

  it('[FE_10_2] opens an import', async () => {
    setup()

    const [row] = await dataRows()
    expect(within(row as HTMLElement).getByRole('link')).toHaveAttribute('href', '/i-1')
  })

  it('[FE_10_2] says why the imports could not be loaded', async () => {
    renderWithQueries(
      <MemoryRouter>
        <Imports
          uploadImport={vi.fn()}
          listImports={() => Promise.reject(new NetworkError())}
          listPrograms={() => Promise.reject(new NetworkError())}
          getSettings={settingsOf()}
          page={undefined}
          onPageChange={vi.fn()}
          onUploaded={vi.fn()}
        />
      </MemoryRouter>,
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not load the imports: the API could not be reached.',
    )
  })

  it('[FE_10_2] uploads the chosen file, and finds it among the imports', async () => {
    const { user, uploadImport, onUploaded } = setup()
    await table()

    await upload(user)

    expect(uploadImport).toHaveBeenCalledExactlyOnceWith(file)
    expect(await screen.findByRole('status')).toHaveTextContent('Uploaded customers.jsonl, with 7 rows')
    expect(screen.getByRole('link', { name: 'See its progress' })).toHaveAttribute('href', '/i-2')
    expect(onUploaded).toHaveBeenCalledOnce()
    await waitFor(async () => expect(await dataRows()).toHaveLength(2))

    // The field is empty again, so the same file is not sent twice by mistake.
    await user.click(screen.getByRole('button', { name: 'Upload' }))
    expect(screen.getByText('Choose a file.')).toBeInTheDocument()
    expect(uploadImport).toHaveBeenCalledOnce()
  })

  it("[FE_11_5] states the API's limits of a file, and rejects one over its size before sending it", async () => {
    const { user, uploadImport } = setup({
      getSettings: settingsOf({ ...defaultSettings, imports: { maxBytes: 2_000_000, maxLines: 500 } }),
    })
    const large = new File(['{}'], 'large.jsonl')
    Object.defineProperty(large, 'size', { value: 2_000_001 })

    expect(await screen.findByText('JSON Lines, up to 2 MB and 500 lines.')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('File'), { target: { files: [large] } })
    await user.click(screen.getByRole('button', { name: 'Upload' }))

    expect(screen.getByText('The file is over 2 MB.')).toBeInTheDocument()
    expect(uploadImport).not.toHaveBeenCalled()
  })

  it("[FE_11_5] leaves the file's size to the API when its limits could not be read", async () => {
    const { user, uploadImport } = setup({ getSettings: () => Promise.reject(new NetworkError()) })
    const large = new File(['{}'], 'large.jsonl')
    Object.defineProperty(large, 'size', { value: 10_000_001 })

    expect(screen.getByText('JSON Lines.')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('File'), { target: { files: [large] } })
    await user.click(screen.getByRole('button', { name: 'Upload' }))

    expect(uploadImport).toHaveBeenCalledWith(large)
  })
})
