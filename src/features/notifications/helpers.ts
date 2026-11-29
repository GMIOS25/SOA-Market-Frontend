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
