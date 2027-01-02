import { useQuery } from '@tanstack/react-query'
import { Bell, Check, CheckCheck, Loader2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Skeleton } from '@/components/ui/skeleton'
import { useAuthSession } from '@/lib/auth/session'
import { cn } from '@/lib/utils'
import {
  apiGetUnreadCount,
  apiListNotifications,
  notificationKeys,
  QUICK_VIEW_COUNT,
  UNREAD_POLL_MS,
  type InboxMessage,
} from './api'
import { actionHref, extractNotificationCode, formatNotificationTime, isUnread } from './helpers'
import { NotificationActionError } from './NotificationActionError'
import { useNotificationActions } from './useNotificationActions'

/** Chuông trên Topbar của cả Người mua và Nhà bán/Quản trị: badge số chưa đọc + dropdown xem nhanh (T3-10). */
export function NotificationBell() {
  const { t } = useTranslation('notifications')
  const { accessToken, mfaSetupRequired } = useAuthSession()
  const [open, setOpen] = useState(false)
  const actions = useNotificationActions()

  const unreadQuery = useQuery({
    queryKey: notificationKeys.unreadCount,
    queryFn: apiGetUnreadCount,
    enabled: Boolean(accessToken) && !mfaSetupRequired,
    refetchInterval: UNREAD_POLL_MS,
  })
  const latestQuery = useQuery({
    queryKey: notificationKeys.list({ page: 1, pageSize: QUICK_VIEW_COUNT }),
    queryFn: () => apiListNotifications({ page: 1, pageSize: QUICK_VIEW_COUNT }),
    enabled: Boolean(accessToken) && !mfaSetupRequired && open,
  })

  const unread = unreadQuery.data ?? 0
  const items = latestQuery.data?.data ?? []

  return (
    <DropdownMenu
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) actions.clearError()
      }}
    >
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="relative"
          aria-label={unread > 0 ? t('bell.unreadLabel', { count: unread }) : t('bell.label')}
        >
          <Bell aria-hidden="true" />
          {unread > 0 && (
            <span
              aria-hidden="true"
              className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-cta px-1 text-[10px] font-bold text-cta-foreground tabular-nums"
            >
              {unread > 99 ? '99+' : unread}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
          <p className="text-sm font-semibold text-foreground">{t('title')}</p>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            disabled={unread === 0 || actions.readingAll}
            onClick={actions.markAllRead}
          >
            {actions.readingAll ? (
              <Loader2 aria-hidden="true" className="animate-spin" />
            ) : (
              <CheckCheck aria-hidden="true" />
            )}
            {t('markAllRead')}
          </Button>
        </div>

        {actions.error && <NotificationActionError compact error={actions.error} onDismiss={actions.clearError} />}

        <div className="max-h-80 overflow-y-auto">
          {latestQuery.isPending ? (
            <div role="status" aria-busy="true" className="space-y-2 p-3">
              <span className="sr-only">{t('title')}</span>
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
            </div>
          ) : latestQuery.error ? (
            <div className="flex flex-col items-center gap-2 px-3 py-4 text-center">
              <p className="text-sm text-muted-foreground">{t('loadError')}</p>
              <Button type="button" variant="outline" size="sm" onClick={() => void latestQuery.refetch()}>
                {t('bell.retry')}
              </Button>
            </div>
          ) : items.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-muted-foreground">{t('bell.quickViewEmpty')}</p>
          ) : (
            <ul className="p-1.5">
              {items.map((item) => (
                <QuickViewItem
                  key={item.notificationId}
                  item={item}
                  reading={actions.readingId === item.notificationId}
                  onMarkRead={(target) => {
                    if (isUnread(target)) actions.markRead(target)
                  }}
                />
              ))}
            </ul>
          )}
        </div>

        <div className="border-t border-border p-1.5">
          <Button asChild variant="ghost" size="sm" className="w-full">
            <Link to="/account/notifications">{t('bell.viewAll')}</Link>
          </Button>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function QuickViewItem({
  item,
  reading,
  onMarkRead,
}: {
  item: InboxMessage
  reading: boolean
  onMarkRead: (item: InboxMessage) => void
}) {
  const { t } = useTranslation('notifications')
  const href = actionHref(item.actionUrl)
  const unread = isUnread(item)
  const code = extractNotificationCode(item.title, item.message)
  const timeLabel = formatNotificationTime(item.createdAt)
  const label = (
    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
      <div className="flex items-start gap-2">
        {unread && <span aria-hidden="true" className="mt-1.5 size-2 shrink-0 rounded-full bg-cta" />}
        <span className={cn('line-clamp-2 min-w-0 flex-1 text-xs leading-snug', unread ? 'font-semibold text-foreground' : 'font-normal text-foreground')}>
          {item.title}
        </span>
      </div>
      {item.message && (
        <p className={cn('line-clamp-2 text-[11px] leading-snug text-muted-foreground', unread && 'pl-4')}>
          {item.message}
        </p>
      )}
      {(code || timeLabel) && (
        <div className={cn('flex flex-wrap items-center gap-1.5 pt-0.5 text-[10px] text-muted-foreground', unread && 'pl-4')}>
          {code && (
            <span className="rounded bg-muted px-1.5 py-0.5 font-mono font-medium text-foreground">
              {code}
            </span>
          )}
          {timeLabel && <span className="tabular-nums">{timeLabel}</span>}
        </div>
      )}
      <span className="sr-only">{unread ? t('unread') : t('read')}</span>
    </div>
  )
  const itemClass = cn('min-w-0 flex-1 items-start py-2', unread && 'bg-primary-soft')

  return (
    <li className="flex items-center gap-1">
      {href?.kind === 'internal' && (
        <DropdownMenuItem asChild className={itemClass}>
          <Link to={href.to} onClick={() => onMarkRead(item)}>
            {label}
          </Link>
        </DropdownMenuItem>
      )}
      {href?.kind === 'external' && (
        <DropdownMenuItem asChild className={itemClass}>
          <a href={href.href} target="_blank" rel="noopener noreferrer" onClick={() => onMarkRead(item)}>
            {label}
          </a>
        </DropdownMenuItem>
      )}
      {href === null && (
        <DropdownMenuItem className={itemClass} onSelect={() => onMarkRead(item)}>
          {label}
        </DropdownMenuItem>
      )}
      {unread && (
        <DropdownMenuItem
          className="justify-center text-muted-foreground"
          aria-label={t('markReadOf', { title: item.title })}
          disabled={reading}
          onSelect={(event) => {
            // Giữ dropdown mở để người dùng đọc tiếp; badge vẫn giảm ngay sau khi backend trả lời.
            event.preventDefault()
            onMarkRead(item)
          }}
        >
          <Check aria-hidden="true" />
        </DropdownMenuItem>
      )}
    </li>
  )
}
