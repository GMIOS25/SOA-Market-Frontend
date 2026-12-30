import { APP_TIMEZONE, dayjs } from '@/lib/dayjs'

export type ActionHref = { kind: 'internal'; to: string } | { kind: 'external'; href: string }

/**
 * Trang mà thông báo mở đến. Backend chỉ lưu đường dẫn nội bộ (`/account/orders/…`) hoặc URL http(s) cùng chỗ;
 * mọi dạng khác (kể cả `javascript:` và `//hostKhac`) bị bỏ qua để không bao giờ render thành liên kết.
 */
export function actionHref(actionUrl: string | null | undefined): ActionHref | null {
  if (!actionUrl) return null
  if (actionUrl.startsWith('/') && !actionUrl.startsWith('//') && !actionUrl.startsWith('/\\')) {
    return { kind: 'internal', to: actionUrl }
  }
  try {
    const url = new URL(actionUrl)
    if (url.protocol === 'http:' || url.protocol === 'https:') return { kind: 'external', href: url.toString() }
  } catch {
    return null
  }
  return null
}

export function isUnread(item: { readAt: string | null }): boolean {
  return item.readAt === null
}

const CODE_REGEX = /\b(?:ORD-\d{6,8}-[A-Z0-9]+|SO-\d{6,8}-[A-Z0-9-]+|CPL-\d{6,8}-[A-Z0-9]+|(?:GHN|GHTK|VNPOST)-[A-Z0-9-]+|[A-Z]{2}\d[A-Z0-9]{3,})\b/i

/** Trích mã đơn, mã gói, mã khiếu nại hoặc mã vận đơn từ nội dung thông báo để người dùng phân biệt nhanh (REQ-QOL-013). */
export function extractNotificationCode(title: string, message?: string | null): string | null {
  const haystack = `${title} ${message ?? ''}`
  const match = haystack.match(CODE_REGEX)
  return match ? match[0].toUpperCase() : null
}

/** Định dạng thời gian tương đối tiếng Việt trong múi giờ `Asia/Ho_Chi_Minh` (REQ-QOL-013). */
export function formatNotificationTime(iso: string, now?: Date): string {
  const target = dayjs(iso).tz(APP_TIMEZONE)
  if (!target.isValid()) return ''
  const ref = now ? dayjs(now).tz(APP_TIMEZONE) : dayjs().tz(APP_TIMEZONE)
  const diffHours = Math.abs(ref.diff(target, 'hour', true))
  if (diffHours < 24) {
    return target.from(ref)
  }
  return target.format('DD/MM HH:mm')
}
