import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { ApiError } from '@/api/errors'
import { apiReadAllNotifications, apiReadNotification, notificationKeys, type InboxMessage } from './api'
import { applyReadAllReceipt, applyReadReceipt } from './inbox-cache'

export type NotificationActionError = { source: 'read' | 'readAll'; error: ApiError | Error }

export type NotificationActions = {
  markRead: (item: InboxMessage) => void
  /** Id của thông báo đang được gửi lên, để khoá nút của đúng dòng đó. */
  readingId: string | null
  markAllRead: () => void
  readingAll: boolean
  error: NotificationActionError | null
  clearError: () => void
}

function toDisplayError(caught: unknown): ApiError | Error {
  return caught instanceof ApiError || caught instanceof Error ? caught : new Error(String(caught))
}

/** Đọc một hoặc tất cả thông báo; cache lấy số chưa đọc thẳng từ phản hồi backend nên badge giảm ngay (AC2). */
export function useNotificationActions(): NotificationActions {
  const queryClient = useQueryClient()
  const [error, setError] = useState<NotificationActionError | null>(null)

  const readMutation = useMutation({
    mutationFn: (item: InboxMessage) => apiReadNotification(item.notificationId),
    onSuccess: (receipt) => {
      setError(null)
      applyReadReceipt(queryClient, receipt)
    },
    onError: (caught) => {
      setError({ source: 'read', error: toDisplayError(caught) })
      // 403/404: dòng này không còn là thông báo của người dùng — tải lại để danh sách khớp server.
      void queryClient.invalidateQueries({ queryKey: notificationKeys.root })
    },
  })
  const readAllMutation = useMutation({
    mutationFn: apiReadAllNotifications,
    onSuccess: (receipt) => {
      setError(null)
      applyReadAllReceipt(queryClient, receipt)
    },
    onError: (caught) => setError({ source: 'readAll', error: toDisplayError(caught) }),
  })

  return {
    markRead: (item) => readMutation.mutate(item),
    readingId: readMutation.isPending ? (readMutation.variables?.notificationId ?? null) : null,
    markAllRead: () => readAllMutation.mutate(),
    readingAll: readAllMutation.isPending,
    error,
    clearError: () => setError(null),
  }
}
