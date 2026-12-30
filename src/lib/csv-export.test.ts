// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { buildCsvContent, exportPaginatedToCsv, exportRowsToCsv, MAX_CSV_ROWS, sanitizeCsvCell, UTF8_BOM } from './csv-export'

describe('csv-export (REQ-QOL-018)', () => {
  it('neutralizes spreadsheet formula injection prefixes and escapes RFC-4180 characters', () => {
    expect(sanitizeCsvCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)")
    expect(sanitizeCsvCell('+cmd|"/c calc"!A0')).toBe('"\'+cmd|""/c calc""!A0"')
    expect(sanitizeCsvCell('-123')).toBe("'-123")
    expect(sanitizeCsvCell('@evil')).toBe("'@evil")
    expect(sanitizeCsvCell('\tformula')).toBe("'\tformula")
    expect(sanitizeCsvCell('\rformula')).toBe('"\'\rformula"')
    expect(sanitizeCsvCell('Áo thun "Cao cấp", Đỏ')).toBe('"Áo thun ""Cao cấp"", Đỏ"')
    expect(sanitizeCsvCell(null)).toBe('')
    expect(sanitizeCsvCell(undefined)).toBe('')
  })

  it('prepends UTF-8 BOM and preserves Vietnamese diacritics', () => {
    const csv = buildCsvContent(
      [
        { header: 'Mã đơn', value: (r: { code: string; note: string }) => r.code },
        { header: 'Ghi chú', value: (r) => r.note },
      ],
      [{ code: 'ORD-01', note: 'Giao giờ hành chính, Hà Nội' }],
    )
    expect(csv.startsWith(UTF8_BOM)).toBe(true)
    expect(csv).toBe(`${UTF8_BOM}Mã đơn,Ghi chú\r\nORD-01,"Giao giờ hành chính, Hà Nội"`)
  })

  it('blocks export when exceeding MAX_CSV_ROWS guard and triggers download otherwise', () => {
    expect(
      exportRowsToCsv({
        filename: 'orders',
        columns: [{ header: 'ID', value: (r: string) => r }],
        rows: ['1'],
        totalCount: MAX_CSV_ROWS + 1,
      }),
    ).toEqual({ status: 'too_large', maxRows: MAX_CSV_ROWS })

    const createObjectURL = vi.fn(() => 'blob:mock-url')
    const revokeObjectURL = vi.fn()
    const origCreate = URL.createObjectURL
    const origRevoke = URL.revokeObjectURL
    URL.createObjectURL = createObjectURL
    URL.revokeObjectURL = revokeObjectURL
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    try {
      const result = exportRowsToCsv({
        filename: 'orders',
        columns: [{ header: 'Mã', value: (r: string) => r }],
        rows: ['ORD-01'],
      })
      expect(result).toEqual({ status: 'exported', count: 1 })
      expect(createObjectURL).toHaveBeenCalledTimes(1)
      expect(clickSpy).toHaveBeenCalledTimes(1)
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-url')
    } finally {
      clickSpy.mockRestore()
      URL.createObjectURL = origCreate
      URL.revokeObjectURL = origRevoke
    }
  })
})

describe('exportPaginatedToCsv', () => {
  it('fetches multiple pages and exports combined rows in a single CSV download', async () => {
    let capturedBlob: Blob | null = null
    const createObjectURL = vi.fn((blob: Blob) => {
      capturedBlob = blob
      return 'blob:paginated-url'
    })
    const revokeObjectURL = vi.fn()
    const origCreate = URL.createObjectURL
    const origRevoke = URL.revokeObjectURL
    URL.createObjectURL = createObjectURL as unknown as typeof URL.createObjectURL
    URL.revokeObjectURL = revokeObjectURL
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    const fetchPage = vi.fn(async (page: number) => ({
      data: [{ id: `row-${page}a` }, { id: `row-${page}b` }],
      pagination: { totalItems: 6, totalPages: 3 },
    }))
    try {
      const result = await exportPaginatedToCsv({
        filename: 'all-orders',
        columns: [{ header: 'ID', value: (r: { id: string }) => r.id }],
        fetchPage,
        knownTotalCount: 6,
        pageSize: 2,
      })
      expect(result).toEqual({ status: 'exported', count: 6 })
      expect(fetchPage).toHaveBeenCalledTimes(3)
      expect(fetchPage).toHaveBeenNthCalledWith(1, 1, 2)
      expect(fetchPage).toHaveBeenNthCalledWith(2, 2, 2)
      expect(fetchPage).toHaveBeenNthCalledWith(3, 3, 2)
      expect(createObjectURL).toHaveBeenCalledTimes(1)
      expect(clickSpy).toHaveBeenCalledTimes(1)
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:paginated-url')
      const blob = capturedBlob as unknown as Blob
      const bytes = new Uint8Array(await blob.arrayBuffer())
      expect(Array.from(bytes.slice(0, 3))).toEqual([0xef, 0xbb, 0xbf])
      const text = await blob.text()
      expect(text).toBe('ID\r\nrow-1a\r\nrow-1b\r\nrow-2a\r\nrow-2b\r\nrow-3a\r\nrow-3b')
    } finally {
      clickSpy.mockRestore()
      URL.createObjectURL = origCreate
      URL.revokeObjectURL = origRevoke
    }
  })

  it('short-circuits with too_large and zero fetches when knownTotalCount exceeds MAX_CSV_ROWS', async () => {
    const fetchPage = vi.fn()
    const result = await exportPaginatedToCsv({
      filename: 'too-big',
      columns: [{ header: 'ID', value: (r: { id: string }) => r.id }],
      fetchPage,
      knownTotalCount: MAX_CSV_ROWS + 1,
    })
    expect(result).toEqual({
      status: 'too_large',
      maxRows: MAX_CSV_ROWS,
      totalCount: MAX_CSV_ROWS + 1,
    })
    expect(fetchPage).not.toHaveBeenCalled()
  })

  it('returns too_large when API pagination.totalItems exceeds MAX_CSV_ROWS', async () => {
    const fetchPage = vi.fn().mockResolvedValue({
      data: [{ id: '1' }],
      pagination: { totalItems: MAX_CSV_ROWS + 5, totalPages: 200 },
    })
    const result = await exportPaginatedToCsv({
      filename: 'too-big-api',
      columns: [{ header: 'ID', value: (r: { id: string }) => r.id }],
      fetchPage,
    })
    expect(result).toEqual({
      status: 'too_large',
      maxRows: MAX_CSV_ROWS,
      totalCount: MAX_CSV_ROWS + 5,
    })
    expect(fetchPage).toHaveBeenCalledTimes(1)
  })

  it('returns empty without downloading when zero rows are returned', async () => {
    const createObjectURL = vi.fn(() => 'blob:empty')
    const origCreate = URL.createObjectURL
    URL.createObjectURL = createObjectURL
    const fetchPage = vi.fn().mockResolvedValue({
      data: [],
      pagination: { totalItems: 0, totalPages: 0 },
    })
    try {
      const result = await exportPaginatedToCsv({
        filename: 'empty',
        columns: [{ header: 'ID', value: (r: { id: string }) => r.id }],
        fetchPage,
      })
      expect(result).toEqual({ status: 'empty' })
      expect(createObjectURL).not.toHaveBeenCalled()
    } finally {
      URL.createObjectURL = origCreate
    }
  })
})
