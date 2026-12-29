// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { buildCsvContent, exportRowsToCsv, MAX_CSV_ROWS, sanitizeCsvCell, UTF8_BOM } from './csv-export'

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
