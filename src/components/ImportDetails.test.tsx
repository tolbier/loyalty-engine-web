import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, NetworkError } from '../api/errors.ts'
import type { Collection, Import, ImportRow, ImportRowStatus, Page } from '../api/types.ts'
import type { GetSettings } from '../queries/settings.ts'
import { renderWithQueries } from '../test/renderWithQueries.tsx'
import { defaultSettings, settingsOf } from '../test/settings.ts'
import { ImportDetails, type RowFilter } from './ImportDetails.tsx'
import { saveFile } from './saveFile.ts'

vi.mock('./saveFile.ts', () => ({ saveFile: vi.fn() }))

const completed: Import = {
  id: 'i-1',
  status: 'completed',
  totalRows: 3,
  pendingRows: 0,
  appliedRows: 2,
  failedRows: 1,
  insertedAt: '2026-12-10T10:00:00Z',
}

const processing: Import = {
  ...completed,
  status: 'processing',
  pendingRows: 2,
  appliedRows: 1,
  failedRows: 0,
}

const customerRow: ImportRow = {
  id: 'i-1:1',
  line: 1,
  record: 'customer',
  customerReference: 'C-1',
  data: { name: 'Ada', email: 'ada@example.com' },
  status: 'applied',
  reason: null,
  transactionId: null,
}

const appliedRow: ImportRow = {
  id: 'i-1:2',
  line: 2,
  record: 'operation',
  customerReference: 'C-1',
  data: { operationId: 'op-1', type: 'earn', currency: 'ACME', amount: 1500, externalReference: null },
  status: 'applied',
  reason: null,
  transactionId: 't-1',
}

const failedRow: ImportRow = {
  id: 'i-1:3',
  line: 3,
  record: 'operation',
  customerReference: 'C-9',
  data: { operationId: 'op-2', type: 'redeem', currency: 'ACME', amount: 30, externalReference: 'order-7' },
  status: 'failed',
  reason: 'unknown_customer',
  transactionId: null,
}

const noPages = { first: null, prev: null, next: null, last: null }

type ListRows = (id: string, status?: ImportRowStatus, page?: Page) => Promise<Collection<ImportRow>>

const listAll: ListRows = (_id, status) => {
  const items = [customerRow, appliedRow, failedRow].filter((row) => !status || row.status === status)
  return Promise.resolve({ items, total: items.length, pages: noPages })
}

type HarnessProps = {
  getImport: () => Promise<Import>
  listImportRows: ListRows
  getSettings: GetSettings
  initialFilter: RowFilter | undefined
  onBack: () => void
}

/** Keeps the filter and the page, as the URL does. */
function Harness({ initialFilter, ...props }: HarnessProps) {
  const [filter, setFilter] = useState(initialFilter)
  const [page, setPage] = useState<Page | undefined>(undefined)
  return (
    <ImportDetails
      importId="i-1"
      filter={filter}
      page={page}
      onChange={(nextFilter, nextPage) => {
        setFilter(nextFilter)
        setPage(nextPage)
      }}
      {...props}
    />
  )
}

function setup({
  getImport = () => Promise.resolve(completed),
  listImportRows = listAll,
  getSettings = settingsOf(),
  initialFilter,
}: {
  getImport?: () => Promise<Import>
  listImportRows?: ListRows
  getSettings?: GetSettings
  initialFilter?: RowFilter
} = {}) {
  const listRows = vi.fn(listImportRows)
  const onBack = vi.fn()

  renderWithQueries(
    <Harness
      getImport={getImport}
      listImportRows={listRows}
      getSettings={getSettings}
      initialFilter={initialFilter}
      onBack={onBack}
    />,
  )
  return { user: userEvent.setup({ advanceTimers: vi.advanceTimersByTime }), listRows, onBack }
}

const rowTexts = async () => {
  const table = await screen.findByRole('table', { name: 'Rows' })
  return within(table)
    .getAllByRole('row')
    .slice(1)
    .map((row) =>
      within(row)
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    )
}

describe('ImportDetails', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.mocked(saveFile).mockClear()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("[FE_10_2] shows the import's totals", async () => {
    setup()

    const totals = await screen.findByRole('list', { name: 'Totals' })
    expect(
      within(totals)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['Rows3', 'Applied2', 'Failed1', 'Pending0'])
    expect(screen.getByText('Completed.')).toBeInTheDocument()
  })

  it('[FE_10_2] opens on the failed rows when there are any, with the reason of each', async () => {
    const { listRows } = setup()

    expect(await rowTexts()).toEqual([
      ['3', 'C-9', 'Redemption', '-30 ACME', 'Failed', 'The partner has no such customer'],
    ])
    expect(screen.getByLabelText('Status')).toHaveValue('failed')
    expect(listRows).toHaveBeenCalledExactlyOnceWith('i-1', 'failed', undefined)
  })

  it('[FE_10_2] opens on every row when none failed, with the transaction of an applied operation', async () => {
    const { listRows } = setup({
      getImport: () => Promise.resolve({ ...completed, totalRows: 2, failedRows: 0 }),
      listImportRows: () => Promise.resolve({ items: [customerRow, appliedRow], total: 2, pages: noPages }),
    })

    expect(await rowTexts()).toEqual([
      ['1', 'C-1', 'Customer', 'Ada, ada@example.com', 'Applied', ''],
      ['2', 'C-1', 'Earn', '+1,500 ACME', 'Applied', 'Transaction t-1'],
    ])
    expect(listRows).toHaveBeenCalledExactlyOnceWith('i-1', undefined, undefined)
    expect(screen.queryByRole('button', { name: 'Download failed rows' })).not.toBeInTheDocument()
  })

  it('[FE_10_2] filters the rows by status, from the first page', async () => {
    const { user, listRows } = setup()
    await rowTexts()

    await user.selectOptions(screen.getByLabelText('Status'), 'All rows')
    await waitFor(async () => expect(await rowTexts()).toHaveLength(3))
    expect(listRows).toHaveBeenLastCalledWith('i-1', undefined, undefined)

    await user.selectOptions(screen.getByLabelText('Status'), 'Pending')
    expect(await screen.findByText('No rows with this status.')).toBeInTheDocument()
  })

  it('[FE_10_2] opens on the filter of the URL', async () => {
    setup({ initialFilter: 'all' })

    expect(await rowTexts()).toHaveLength(3)
  })

  it('[FE_10_2] goes to another page, keeping the status', async () => {
    const next = { number: 2, size: 20 }
    const { user, listRows } = setup({
      listImportRows: () =>
        Promise.resolve({ items: [failedRow], total: 21, pages: { ...noPages, next, last: next } }),
    })
    await rowTexts()

    await user.click(screen.getByRole('button', { name: 'Next page' }))

    await waitFor(() => expect(listRows).toHaveBeenLastCalledWith('i-1', 'failed', next))
  })

  it('[FE_10_2] refreshes the progress and the rows until the import ends', async () => {
    let current = processing
    const getImport = vi.fn(() => Promise.resolve(current))
    const { listRows } = setup({ getImport })

    expect(await screen.findByText(/^Processing/)).toBeInTheDocument()
    await waitFor(() => expect(listRows).toHaveBeenCalledOnce())

    // Nothing new, so the rows are not read again.
    await act(() => vi.advanceTimersByTimeAsync(2_100))
    expect(getImport.mock.calls.length).toBeGreaterThan(1)
    expect(listRows).toHaveBeenCalledOnce()

    current = completed
    await act(() => vi.advanceTimersByTimeAsync(2_100))
    expect(await screen.findByText('Completed.')).toBeInTheDocument()
    await waitFor(() => expect(listRows).toHaveBeenCalledTimes(2))
    // The rows on screen stay the ones that were open.
    expect(screen.getByLabelText('Status')).toHaveValue('all')

    const reads = getImport.mock.calls.length
    await act(() => vi.advanceTimersByTimeAsync(10_000))
    expect(getImport).toHaveBeenCalledTimes(reads)
  })

  it('[FE_10_2] says why the failed rows could not be downloaded', async () => {
    const { user } = setup({
      listImportRows: (id, status, page) =>
        page?.size === 100 ? Promise.reject(new NetworkError()) : listAll(id, status, page),
    })
    await rowTexts()

    await user.click(screen.getByRole('button', { name: 'Download failed rows' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not download the failed rows: the API could not be reached.',
    )
    expect(saveFile).not.toHaveBeenCalled()
  })

  it('[FE_10_2] shows the code of a reason it does not know', async () => {
    setup({
      listImportRows: () =>
        Promise.resolve({ items: [{ ...failedRow, reason: 'brand_new' }], total: 1, pages: noPages }),
    })

    expect((await rowTexts())[0]).toContain('brand_new')
  })

  it('[FE_10_2] says when the import does not exist, and goes back', async () => {
    const { user, onBack } = setup({
      getImport: () =>
        Promise.reject(new ApiError(404, [{ status: 404, code: 'not_found', title: 'Not Found' }])),
    })

    expect(await screen.findByRole('alert')).toHaveTextContent('Import not found.')
    await user.click(screen.getByRole('button', { name: 'Back to imports' }))
    expect(onBack).toHaveBeenCalledOnce()
  })

  it('[FE_10_2] says why the import or its rows could not be loaded', async () => {
    setup({ listImportRows: () => Promise.reject(new NetworkError()) })

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not load the rows: the API could not be reached.',
    )
  })

  it("[FE_11_5] downloads every failed row, with its reason, in the API's largest pages, as a file to correct and upload again", async () => {
    const next = { number: 2, size: 50 }
    const failedCustomer: ImportRow = {
      ...customerRow,
      data: { name: null, email: 'ada@example.com' },
      status: 'failed',
      reason: 'name_required',
    }
    const { user, listRows } = setup({
      getSettings: settingsOf({ ...defaultSettings, pagination: { maxSize: 50 } }),
      listImportRows: (_id, _status, page) =>
        Promise.resolve(
          page?.number === 1
            ? { items: [failedCustomer], total: 2, pages: { ...noPages, next } }
            : { items: [failedRow], total: 2, pages: noPages },
        ),
    })
    await rowTexts()

    await user.click(screen.getByRole('button', { name: 'Download failed rows' }))

    await waitFor(() => expect(saveFile).toHaveBeenCalledOnce())
    expect(listRows).toHaveBeenCalledWith('i-1', 'failed', { number: 1, size: 50 })
    expect(listRows).toHaveBeenLastCalledWith('i-1', 'failed', next)
    const [name, content] = vi.mocked(saveFile).mock.calls[0]!
    expect(name).toBe('import-failed-rows.jsonl')
    expect(
      content
        .trim()
        .split('\n')
        .map((line) => JSON.parse(line)),
    ).toEqual([
      {
        record: 'customer',
        customerReference: 'C-1',
        email: 'ada@example.com',
        reason: 'name_required',
      },
      {
        record: 'operation',
        customerReference: 'C-9',
        operationId: 'op-2',
        type: 'redeem',
        currency: 'ACME',
        amount: 30,
        externalReference: 'order-7',
        reason: 'unknown_customer',
      },
    ])
  })
})
