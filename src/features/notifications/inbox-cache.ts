import type { QueryClient } from '@tanstack/react-query'
import { notificationKeys, type Inbox, type ListNotificationsParams, type ReadAllReceipt, type ReadReceipt } from './api'

function cachedLists(queryClient: QueryClient): Array<[readonly unknown[], Inbox, boolean]> {
  return queryClient.getQueriesData<Inbox>({ queryKey: notificationKeys.root }).flatMap(([key, inbox]) => {
    // `unreadCount` nằm cùng gốc `['notifications']` nhưng chứa một con số, không phải hộp thư.
    if (!inbox || key[1] !== 'list') return []
    const params = key[2] as ListNotificationsParams | undefined
    return [[key, inbox, Boolean(params?.unreadOnly)]]
  })
}

/**
 * Áp phản hồi của `POST /v1/notifications/{id}/read` vào cache: số chưa đọc lấy thẳng từ backend nên badge giảm
 * ngay, không phải chờ tải lại (AC2 của hợp đồng); trang lọc "chưa đọc" bỏ luôn dòng vừa đọc.
 */
export function applyReadReceipt(queryClient: QueryClient, receipt: ReadReceipt) {
  queryClient.setQueryData(notificationKeys.unreadCount, receipt.unreadCount)
  for (const [key, inbox, unreadOnly] of cachedLists(queryClient)) {
    const data = inbox.data ?? []
    if (!data.some((item) => item.notificationId === receipt.notificationId)) continue
    const next = unreadOnly
      ? data.filter((item) => item.notificationId !== receipt.notificationId)
      : data.map((item) => (item.notificationId === receipt.notificationId && !item.readAt ? { ...item, readAt: receipt.readAt } : item))
    queryClient.setQueryData(key, { ...inbox, data: next, unreadCount: receipt.unreadCount })
  }
  // Phân trang của trang "chưa đọc" vừa đổi số dòng: tải lại nền để khớp server, giao diện không nhấp nháy.
  void queryClient.invalidateQueries({ queryKey: ['notifications', 'list'] })
}

/**
 * Áp phản hồi của `POST /v1/notifications/read-all`: backend không trả thời điểm đọc của từng dòng, nên đánh dấu
 * tạm bằng thời gian máy rồi tải lại nền; số chưa đọc vẫn về 0 ngay từ phản hồi.
 */
export function applyReadAllReceipt(queryClient: QueryClient, receipt: ReadAllReceipt) {
  queryClient.setQueryData(notificationKeys.unreadCount, receipt.unreadCount)
  const readAt = new Date().toISOString()
  for (const [key, inbox, unreadOnly] of cachedLists(queryClient)) {
    const data = inbox.data ?? []
    const next = unreadOnly ? [] : data.map((item) => (item.readAt ? item : { ...item, readAt }))
    queryClient.setQueryData(key, { ...inbox, data: next, unreadCount: receipt.unreadCount })
  }
  void queryClient.invalidateQueries({ queryKey: ['notifications', 'list'] })
}
