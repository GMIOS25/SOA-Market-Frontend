import i18n from '@/lib/i18n'
import { formatNumber } from '@/lib/format'

/** Khóa dựng động nên không khớp kiểu khóa liệt kê của i18next. */
const translate = i18n.t as unknown as (key: string, options?: Record<string, unknown>) => string

/** "expected length >= 1", "expected number to be at least 10", "expected number <= 50000"… */
const COMPARISON = /^expected (number|length)(?: to be)?\s*(>=|>|<=|<|at least|at most)\s*(-?\d+(?:\.\d+)?)$/

function bound(raw: string): string {
  const value = Number(raw)
  return Number.isInteger(value) ? formatNumber(value) : raw
}

function message(key: string, options: Record<string, string> = {}): string {
  return translate(`validation.${key}`, { ns: 'common', ...options })
}

/**
 * Dịch `details[].reason` của lỗi 422 do trình kiểm tra dữ liệu của backend (Huma) sinh ra — tiếng Anh —
 * sang thông điệp tiếng Việt. Lý do nghiệp vụ backend tự trả giữ nguyên; câu tiếng Anh của trình
 * kiểm tra mà chưa biết mẫu thì thay bằng câu chung để không lộ thuật ngữ kỹ thuật.
 */
export function describeFieldReason(reason: string): string {
  const text = reason.trim()
  const comparison = COMPARISON.exec(text)
  if (comparison) {
    const kind = comparison[1]!
    const operator = comparison[2]!
    const limit = bound(comparison[3]!)
    if (operator === 'at least' || operator === '>=' || operator === '>') {
      return message(kind === 'length' ? 'minLength' : 'min', { min: limit })
    }
    return message(kind === 'length' ? 'maxLength' : 'max', { max: limit })
  }
  if (/uuid/i.test(text)) return message('uuid')
  if (/required|blank/i.test(text)) return message('required')
  if (/one of/i.test(text)) return message('oneOf')
  if (/^expected /i.test(text)) return message('invalid')
  return reason
}
