import i18n from '@/lib/i18n'
import { isKnownStatus } from '@/lib/status'

/** Khóa dựng động nên không khớp kiểu khóa liệt kê của i18next. */
const translate = i18n.t as unknown as (key: string, options?: Record<string, unknown>) => string

/** Mã tham số nghiệp vụ xuất hiện trong mô tả ngoại lệ do backend dựng ("quá hạn T_PAY"). */
const PARAM_WORDS: Record<string, string> = {
  T_PAY: 'thanh toán',
  T_CONFIRM: 'xác nhận',
  T_COMPLETE: 'tự hoàn tất',
  T_RESERVE: 'giữ chỗ',
}

/** "NEW_KIND" → "NEW KIND", "SellerLedgerEntry" → "Seller Ledger Entry" cho mã chưa có trong từ điển. */
function splitWords(code: string): string {
  return code
    .replace(/_/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
}

function label(group: 'types' | 'entityTypes', code: string): string {
  return translate(`exceptions.${group}.${code}`, { ns: 'paymentShipping', defaultValue: splitWords(code) })
}

export function exceptionTypeLabel(type: string): string {
  return label('types', type)
}

export function entityTypeLabel(entityType: string): string {
  return label('entityTypes', entityType)
}

/** Thay mã trạng thái và mã tham số trong mô tả của backend bằng chữ tiếng Việt; mã lạ giữ nguyên. */
export function humanizeExceptionSummary(summary: string): string {
  return summary.replace(/[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*/g, (token) => {
    if (isKnownStatus(token)) return translate(token, { ns: 'status' })
    return PARAM_WORDS[token] ?? token
  })
}
