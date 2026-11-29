import { createApiClient } from '@/api/client'
import { unwrap } from '@/api/errors'
import type { SvcNtf } from '@/api/generated'

export type Inbox = SvcNtf.components['schemas']['Inbox']
export type InboxMessage = SvcNtf.components['schemas']['InboxMessage']
export type ReadReceipt = SvcNtf.components['schemas']['ReadReceipt']
export type ReadAllReceipt = SvcNtf.components['schemas']['ReadAllReceipt']
export type ListNotificationsParams = NonNullable<SvcNtf.operations['notifications-list']['parameters']['query']>

export const NOTIFICATIONS_PAGE_SIZE = 20
/** Số thông báo mới nhất hiện trong dropdown của chuông. */
export const QUICK_VIEW_COUNT = 5
/** Chuông tự làm mới số chưa đọc sau mỗi khoảng này (không có kênh realtime ở frontend). */
export const UNREAD_POLL_MS = 60_000

export const ntfClient = createApiClient<SvcNtf.paths>()

export const notificationKeys = {
  root: ['notifications'] as const,
  list: (params: ListNotificationsParams) => ['notifications', 'list', params] as const,
  unreadCount: ['notifications', 'unread-count'] as const,
}

/** `GET /v1/notifications` — hộp thư của chính người dùng, mới nhất trước, kèm `unreadCount` toàn hộp (FR-NTF-002). */
export function apiListNotifications(params: ListNotificationsParams = {}): Promise<Inbox> {
  return unwrap(ntfClient.GET('/v1/notifications', { params: { query: params } }))
}

/** Cùng endpoint với trang nhỏ nhất: backend không có API riêng cho số chưa đọc. */
export async function apiGetUnreadCount(): Promise<number> {
  const inbox = await apiListNotifications({ page: 1, pageSize: 1 })
  return inbox.unreadCount
}

/** `POST /v1/notifications/{id}/read` — thông báo của người khác trả 403, Id không tồn tại trả 404 (E1). */
export function apiReadNotification(notificationId: string): Promise<ReadReceipt> {
  return unwrap(ntfClient.POST('/v1/notifications/{id}/read', { params: { path: { id: notificationId } } }))
}

export function apiReadAllNotifications(): Promise<ReadAllReceipt> {
  return unwrap(ntfClient.POST('/v1/notifications/read-all'))
}
