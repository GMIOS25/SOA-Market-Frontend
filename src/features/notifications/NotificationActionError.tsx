import { TriangleAlert, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ApiError } from '@/api/errors'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { NotificationActionError } from './useNotificationActions'

type Props = {
  error: NotificationActionError
  onDismiss: () => void
  /** Bản thông báo nằm trong dropdown của chuông thì gọn hơn: chỉ một dòng kèm nút đóng. */
  compact?: boolean
}

/** Lỗi khi đánh dấu đã đọc: dùng nguyên thông điệp tiếng Việt của backend (403/404), fallback khi mất mạng. */
export function NotificationActionError({ error, onDismiss, compact = false }: Props) {
  const { t } = useTranslation('notifications')
  const message =
    error.error instanceof ApiError
      ? error.error.message
      : t(error.source === 'read' ? 'errors.readFailed' : 'errors.readAllFailed')
  return (
    <div
      role="alert"
      className={cn(
        'flex items-start border-status-danger-border bg-status-danger text-status-danger-foreground',
        compact ? 'gap-2 border-b px-3 py-2 text-xs' : 'gap-3 rounded-md border p-3 text-sm',
      )}
    >
      <TriangleAlert aria-hidden="true" className={compact ? 'mt-0.5 size-3.5 shrink-0' : 'mt-0.5 size-4 shrink-0'} />
      <p className="flex-1">{message}</p>
      <Button type="button" variant="ghost" size="icon-xs" aria-label={t('errors.dismiss')} onClick={onDismiss}>
        <X aria-hidden="true" />
      </Button>
    </div>
  )
}
