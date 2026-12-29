export const MAX_CSV_ROWS = 10_000
export const CSV_EXPORT_PAGE_SIZE = 100
export const UTF8_BOM = '\uFEFF'

export type CsvColumn<Row> = {
  header: string
  value: (row: Row) => unknown
}

export type CsvExportResult =
  | { status: 'exported'; count: number }
  | { status: 'too_large'; maxRows: number }

export type PaginatedCsvExportResult =
  | { status: 'exported'; count: number }
  | { status: 'empty' }
  | { status: 'too_large'; maxRows: number; totalCount?: number }

export type PaginatedCsvPage<Row> = {
  data?: readonly Row[] | null
  pagination?: {
    totalItems?: number
    totalPages?: number
  } | null
}

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/

/**
 * Chuẩn hóa một ô CSV:
 * - Chống CSV Formula Injection (chèn dấu `'` nếu bắt đầu bằng `=`, `+`, `-`, `@`, `\t`, `\r`).
 * - Bao ngoặc kép theo chuẩn RFC-4180 (`"` -> `""`) khi chứa dấu phẩy, ngoặc kép hoặc xuống dòng.
 */
export function sanitizeCsvCell(raw: unknown): string {
  if (raw === null || raw === undefined) return ''
  let text =
    typeof raw === 'object' ? JSON.stringify(raw) : String(raw)
  if (FORMULA_PREFIX_RE.test(text)) {
    text = `'${text}`
  }
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`
  }
  return text
}

/** Sinh nội dung CSV chuẩn UTF-8 BOM để mở tiếng Việt có dấu đúng phông trên Microsoft Excel. */
export function buildCsvContent<Row>(columns: readonly CsvColumn<Row>[], rows: readonly Row[]): string {
  const headerLine = columns.map((col) => sanitizeCsvCell(col.header)).join(',')
  const bodyLines = rows.map((row) => columns.map((col) => sanitizeCsvCell(col.value(row))).join(','))
  return UTF8_BOM + [headerLine, ...bodyLines].join('\r\n')
}

export function exportRowsToCsv<Row>(options: {
  filename: string
  columns: readonly CsvColumn<Row>[]
  rows: readonly Row[]
  totalCount?: number
}): CsvExportResult {
  const { filename, columns, rows, totalCount } = options
  if (rows.length > MAX_CSV_ROWS || (typeof totalCount === 'number' && totalCount > MAX_CSV_ROWS)) {
    return { status: 'too_large', maxRows: MAX_CSV_ROWS }
  }
  const csv = buildCsvContent(columns, rows)
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`
  link.style.display = 'none'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
  return { status: 'exported', count: rows.length }
}

/**
 * Tải đầy đủ tất cả các trang khớp bộ lọc (tối đa `MAX_CSV_ROWS`) rồi mới xuất CSV,
 * tránh xuất thiếu dữ liệu chỉ gồm trang hiện tại.
 */
export async function exportPaginatedToCsv<Row>(options: {
  filename: string
  columns: readonly CsvColumn<Row>[]
  fetchPage: (page: number, pageSize: number) => Promise<PaginatedCsvPage<Row>>
  knownTotalCount?: number
  pageSize?: number
}): Promise<PaginatedCsvExportResult> {
  const {
    filename,
    columns,
    fetchPage,
    knownTotalCount,
    pageSize = CSV_EXPORT_PAGE_SIZE,
  } = options

  if (typeof knownTotalCount === 'number' && knownTotalCount > MAX_CSV_ROWS) {
    return { status: 'too_large', maxRows: MAX_CSV_ROWS, totalCount: knownTotalCount }
  }

  const allRows: Row[] = []
  const maxPages = Math.ceil(MAX_CSV_ROWS / pageSize) + 1

  for (let page = 1; page <= maxPages; page += 1) {
    const res = await fetchPage(page, pageSize)
    const totalItems = res.pagination?.totalItems
    if (typeof totalItems === 'number' && totalItems > MAX_CSV_ROWS) {
      return { status: 'too_large', maxRows: MAX_CSV_ROWS, totalCount: totalItems }
    }

    const chunk = res.data ?? []
    if (allRows.length + chunk.length > MAX_CSV_ROWS) {
      return { status: 'too_large', maxRows: MAX_CSV_ROWS, totalCount: totalItems }
    }

    allRows.push(...chunk)

    const totalPages = res.pagination?.totalPages
    if (chunk.length === 0) break
    if (typeof totalPages === 'number') {
      if (page >= totalPages) break
    } else if (chunk.length < pageSize) {
      break
    }
  }

  if (allRows.length === 0) {
    return { status: 'empty' }
  }

  const result = exportRowsToCsv({ filename, columns, rows: allRows })
  if (result.status === 'too_large') {
    return { status: 'too_large', maxRows: result.maxRows }
  }
  return { status: 'exported', count: result.count }
}
