import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { CheckCheck, Inbox, Loader2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import { AccountNav, ServiceFallbackBanner } from '@/components/shared'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { formatDateTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import { apiGetUnreadCount, apiListNotifications, NOTIFICATIONS_PAGE_SIZE, notificationKeys, type InboxMessage } from './api'
import { actionHref, isUnread } from './helpers'
import { NotificationActionError } from './NotificationActionError'
import { useNotificationActions } from './useNotificationActions'

const UNREAD_FILTER = 'unread'

/** B15 `/account/notifications` — trung tâm thông báo trong ứng dụng (FR-NTF-002). */
export function NotificationsPage() {
  const { t } = useTranslation('notifications')
  const [searchParams, setSearchParams] = useSearchParams()
  const actions = useNotificationActions()
  const page = Math.max(1, Number(searchParams.get('page')) || 1)
  const unreadOnly = searchParams.get('filter') === UNREAD_FILTER

  const params = { page, pageSize: NOTIFICATIONS_PAGE_SIZE, unreadOnly: unreadOnly || undefined }
  const unreadQuery = useQuery({ queryKey: notificationKeys.unreadCount, queryFn: apiGetUnreadCount })
  const listQuery = useQuery({
    queryKey: notificationKeys.list(params),
    queryFn: () => apiListNotifications(params),
    placeholderData: keepPreviousData,
  })
  const unread = unreadQuery.data ?? 0
  const items = listQuery.data?.data ?? []
  const pagination = listQuery.data?.pagination
  const isPlaceholder = listQuery.isPlaceholderData

  function patchParams(patch: Record<string, string | null>) {
    const next = new URLSearchParams(searchParams)
    for (const [key, value] of Object.entries(patch)) {
      if (value === null) next.delete(key)
      else next.set(key, value)
    }
    setSearchParams(next)
  }

  function markRead(item: InboxMessage) {
    if (isUnread(item)) actions.markRead(item)
  }

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-3 border-b border-border pb-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-[-0.02em] text-foreground">{t('title')}</h1>
            <p className="mt-1 text-sm text-muted-foreground">{t('subtitle')}</p>
          </div>
          <div className="flex items-center gap-3">
            {unreadQuery.isSuccess && (
              <p className="text-sm text-muted-foreground tabular-nums">{t('unreadCount', { count: unread })}</p>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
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
        </div>
        <AccountNav className="self-start max-w-full" />
      </header>

      {actions.error && <NotificationActionError error={actions.error} onDismiss={actions.clearError} />}

      <div
        role="group"
        aria-label={t('filters.label')}
        className="flex self-start gap-1 rounded-lg border border-border bg-card p-1"
      >
        <Button
          type="button"
          variant={unreadOnly ? 'ghost' : 'default'}
          size="sm"
          aria-pressed={!unreadOnly}
          onClick={() => patchParams({ filter: null, page: null })}
        >
          {t('filters.all')}
        </Button>
        <Button
          type="button"
          variant={unreadOnly ? 'default' : 'ghost'}
          size="sm"
          aria-pressed={unreadOnly}
          onClick={() => patchParams({ filter: UNREAD_FILTER, page: null })}
        >
          {t('filters.unread')}
        </Button>
      </div>

      {listQuery.isPending ? (
        <div role="status" aria-busy="true" className="space-y-3">
          <span className="sr-only">{t('title')}</span>
          <Skeleton className="h-24 w-full rounded-lg" />
          <Skeleton className="h-24 w-full rounded-lg" />
          <Skeleton className="h-24 w-full rounded-lg" />
        </div>
      ) : listQuery.error ? (
        <ServiceFallbackBanner
          message={t('loadError')}
          onRetry={() => void listQuery.refetch()}
          isRetrying={listQuery.isFetching}
        />
      ) : items.length === 0 ? (
        <EmptyState unreadOnly={unreadOnly} />
      ) : (
        <>
          <ul className={cn('flex flex-col gap-3', isPlaceholder && 'opacity-60')} aria-busy={isPlaceholder}>
            {items.map((item) => (
              <NotificationItem
                key={item.notificationId}
                item={item}
                reading={actions.readingId === item.notificationId}
                onMarkRead={markRead}
              />
            ))}
          </ul>

          {pagination && pagination.totalPages > 1 && (
            <nav
              className="flex items-center justify-between gap-3 text-sm"
              aria-label={t('pagination.label')}
            >
              <span className="text-muted-foreground tabular-nums">
                {t('pagination.summary', { page, totalPages: pagination.totalPages })}
              </span>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page <= 1 || listQuery.isFetching}
                  onClick={() => patchParams({ page: String(page - 1) })}
                >
                  {t('pagination.prev')}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page >= pagination.totalPages || listQuery.isFetching}
                  onClick={() => patchParams({ page: String(page + 1) })}
                >
                  {t('pagination.next')}
                </Button>
              </div>
            </nav>
          )}
        </>
      )}
    </div>
  )
}

function NotificationItem({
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

  return (
    <li className={cn('rounded-lg border bg-card p-4', unread ? 'border-primary/40' : 'border-border')}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="flex items-start gap-2 text-sm text-foreground">
            {unread && <span aria-hidden="true" className="mt-1.5 size-2 shrink-0 rounded-full bg-cta" />}
            <span className={unread ? 'font-semibold' : 'font-medium'}>{item.title}</span>{' '}
            <span className="sr-only">{unread ? t('unread') : t('read')}</span>
          </p>
          <p className="mt-1 text-sm text-muted-foreground">{item.message}</p>
          <p className="mt-2 text-xs text-muted-foreground">
            <time dateTime={item.createdAt}>{formatDateTime(item.createdAt)}</time>
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {href?.kind === 'internal' && (
            <Button asChild variant="outline" size="sm">
              <Link to={href.to} onClick={() => onMarkRead(item)}>
                {t('viewDetails')}
              </Link>
            </Button>
          )}
          {href?.kind === 'external' && (
            <Button asChild variant="outline" size="sm">
              <a href={href.href} target="_blank" rel="noopener noreferrer" onClick={() => onMarkRead(item)}>
                {t('viewDetails')}
              </a>
            </Button>
          )}
          {unread && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={reading}
              aria-label={t('markReadOf', { title: item.title })}
              onClick={() => onMarkRead(item)}
            >
              {reading && <Loader2 aria-hidden="true" className="animate-spin" />}
              {t('markRead')}
            </Button>
          )}
        </div>
      </div>
    </li>
  )
}

function EmptyState({ unreadOnly }: { unreadOnly: boolean }) {
  const { t } = useTranslation('notifications')
  const Icon = unreadOnly ? CheckCheck : Inbox
  return (
    <section className="flex flex-col items-center gap-3 rounded-lg border border-border bg-card px-6 py-12 text-center">
      <div aria-hidden="true" className="flex size-14 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <Icon className="size-7" />
      </div>
      <h2 className="text-lg font-semibold text-foreground">
        {unreadOnly ? t('emptyUnreadTitle') : t('emptyTitle')}
      </h2>
      {!unreadOnly && <p className="max-w-md text-sm text-muted-foreground">{t('emptyDescription')}</p>}
    </section>
  )
}
