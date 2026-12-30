import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  RefreshCw,
  Search,
  ShieldAlert,
  Store,
  Truck,
  X,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import { ApiError } from '@/api/errors'
import { CopyableId, ProductImage, ServiceFallbackBanner, SlaCountdownPill } from '@/components/shared'
import { Button } from '@/components/ui/button'
import { DisclosurePanel } from '@/components/ui/disclosure-panel'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { StatusBadge } from '@/components/ui/status-badge'
import { TableScroll } from '@/components/ui/table-scroll'
import { useAuthSession } from '@/lib/auth/session'
import { APP_TIMEZONE, dayjs } from '@/lib/dayjs'
import { formatDateTime, formatNumber, formatVnd } from '@/lib/format'
import { cn } from '@/lib/utils'
import { PickupAddressAlert } from '../components/PickupAddressAlert'
import {
  apiGetSellerShop,
  apiListSellerOrders,
  hasValidPickupAddress,
  resolveConfirmStartedAt,
  type SellerOrderSummaryView,
} from '../seller-orders-api'

const STATUS_TABS = [
  'ALL',
  'AWAITING_CONFIRMATION',
  'CONFIRMED',
  'SHIPPING',
  'DELIVERED',
  'COMPLETED',
  'CANCELLED',
  'DELIVERY_FAILED',
] as const

type StatusTab = (typeof STATUS_TABS)[number]

const PAGE_LIMIT = 10

function buildPageNumbers(current: number, totalPages: number): (number | 'ellipsis')[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1)
  }
  const pages: (number | 'ellipsis')[] = [1]
  const start = Math.max(2, current - 1)
  const end = Math.min(totalPages - 1, current + 1)
  if (start > 2) pages.push('ellipsis')
  for (let p = start; p <= end; p += 1) pages.push(p)
  if (end < totalPages - 1) pages.push('ellipsis')
  pages.push(totalPages)
  return pages
}

function SellerOrdersSkeleton() {
  return (
    <div className="space-y-3">
      <Skeleton className="h-16 w-full rounded-lg" />
      <Skeleton className="h-20 w-full rounded-lg" />
      <Skeleton className="h-20 w-full rounded-lg" />
      <Skeleton className="h-20 w-full rounded-lg" />
    </div>
  )
}

function summarizeOrderItems(
  items: SellerOrderSummaryView['items'],
  t: (key: string, options?: Record<string, unknown>) => string,
) {
  const list = items ?? []
  const first = list[0]
  if (!first) {
    return {
      first: null,
      extraCount: 0,
      firstLabel: t('list.table.noItems'),
    }
  }
  return {
    first,
    extraCount: Math.max(0, list.length - 1),
    firstLabel: first.productName || t('common.fallbackProductName', { shortId: first.variantId.slice(0, 8) }),
  }
}

export function SellerOrdersPage() {
  const { t } = useTranslation('sellerOrders')
  const session = useAuthSession()
  const [searchParams, setSearchParams] = useSearchParams()

  const appliedQ = (searchParams.get('q') ?? '').trim()
  const [searchInput, setSearchInput] = useState(appliedQ)
  const [statusTab, setStatusTab] = useState<StatusTab>('ALL')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [page, setPage] = useState(1)
  const [jumpPageInput, setJumpPageInput] = useState('')

  const hasInvalidDateRange = Boolean(fromDate && toDate && fromDate > toDate)
  const hasActiveFilters = statusTab !== 'ALL' || Boolean(appliedQ) || Boolean(fromDate) || Boolean(toDate)

  const fromIso = useMemo(() => {
    if (!fromDate || hasInvalidDateRange) return undefined
    return dayjs.tz(fromDate, APP_TIMEZONE).startOf('day').utc().format()
  }, [fromDate, hasInvalidDateRange])

  const toIso = useMemo(() => {
    if (!toDate || hasInvalidDateRange) return undefined
    return dayjs.tz(toDate, APP_TIMEZONE).endOf('day').utc().format()
  }, [toDate, hasInvalidDateRange])

  const shopQuery = useQuery({
    queryKey: ['seller', 'shop'],
    queryFn: apiGetSellerShop,
    enabled: Boolean(session.accessToken),
    retry: false,
    staleTime: 5 * 60_000,
  })

  const myShop = shopQuery.data
  const myShopId = myShop?.shopId

  const ordersQuery = useQuery({
    queryKey: ['seller-orders', 'list', { status: statusTab, q: appliedQ, fromIso, toIso, page, limit: PAGE_LIMIT }],
    queryFn: () =>
      apiListSellerOrders({
        status: statusTab === 'ALL' ? undefined : statusTab,
        q: appliedQ || undefined,
        from: fromIso,
        to: toIso,
        page,
        limit: PAGE_LIMIT,
      }),
    enabled: Boolean(session.accessToken) && !hasInvalidDateRange,
  })

  const isForbiddenShop = ordersQuery.error instanceof ApiError && ordersQuery.error.status === 403
  const rawOrderItems = ordersQuery.data?.items

  // Cô lập phòng vệ nhiều lớp: chỉ giữ các SellerOrder thuộc đúng shopId của Seller hiện tại.
  const visibleOrders = useMemo(() => {
    const items = rawOrderItems ?? []
    if (!myShopId) return items
    return items.filter((item) => item.shopId === myShopId)
  }, [rawOrderItems, myShopId])

  const totalItems = ordersQuery.data?.total ?? 0
  const totalPages = Math.max(1, ordersQuery.data?.totalPages ?? 1)

  function handlePageChange(nextPage: number) {
    const clamped = Math.min(Math.max(1, nextPage), totalPages)
    setPage(clamped)
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }

  function handleJumpPageSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const target = Number.parseInt(jumpPageInput, 10)
    if (Number.isFinite(target) && target >= 1) {
      handlePageChange(target)
      setJumpPageInput('')
    }
  }

  function handleSearchSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmed = searchInput.trim()
    const next = new URLSearchParams(searchParams)
    if (trimmed) next.set('q', trimmed)
    else next.delete('q')
    setSearchParams(next)
    setPage(1)
  }

  function handleClearFilters() {
    setSearchInput('')
    setSearchParams(new URLSearchParams())
    setStatusTab('ALL')
    setFromDate('')
    setToDate('')
    setPage(1)
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">{t('list.title')}</h1>
            {myShop?.name && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                <Store aria-hidden="true" className="size-3.5 text-primary" />
                {t('common.shopBadge', { name: myShop.name })}
              </span>
            )}
          </div>
          <p className="text-sm text-muted-foreground">{t('list.subtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!ordersQuery.isLoading && !ordersQuery.isError && (
            <span className="text-xs font-medium text-muted-foreground tabular-nums">
              {t('list.totalCount', { count: totalItems })}
            </span>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={ordersQuery.isFetching || hasInvalidDateRange}
            onClick={() => void ordersQuery.refetch()}
          >
            <RefreshCw aria-hidden="true" className={ordersQuery.isFetching ? 'animate-spin' : undefined} />
            {ordersQuery.isFetching ? t('common.refreshing') : t('common.refresh')}
          </Button>
        </div>
      </div>

      <PickupAddressAlert
        proactiveMissing={Boolean(myShop && !hasValidPickupAddress(myShop.pickupAddress))}
      />

      {/* Bộ lọc trạng thái & khoảng thời gian */}
      <section
        aria-label={t('list.filters.statusGroupLabel')}
        className="space-y-4 rounded-lg border border-border bg-card p-4 shadow-xs"
      >
        <form onSubmit={handleSearchSubmit} className="flex max-w-lg items-center gap-2">
          <div className="relative flex-1">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <input
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder={t('list.filters.searchPlaceholder')}
              aria-label={t('list.filters.searchPlaceholder')}
              maxLength={100}
              className="h-9 w-full rounded-md border border-input bg-background pr-8 pl-9 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring"
            />
            {searchInput && (
              <button
                type="button"
                aria-label={t('list.filters.clearSearch')}
                onClick={() => {
                  setSearchInput('')
                  const next = new URLSearchParams(searchParams)
                  next.delete('q')
                  setSearchParams(next)
                  setPage(1)
                }}
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X aria-hidden="true" className="size-3.5" />
              </button>
            )}
          </div>
          <Button type="submit" variant="outline" size="sm">
            {t('list.filters.searchSubmit')}
          </Button>
        </form>

        <div className="flex gap-1.5 overflow-x-auto p-1 [scrollbar-width:thin] sm:flex-wrap" role="group" aria-label={t('list.filters.statusGroupLabel')}>
          {STATUS_TABS.map((tab) => {
            const active = statusTab === tab
            return (
              <button
                key={tab}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setStatusTab(tab)
                  setPage(1)
                }}
                className={cn(
                  'inline-flex min-h-9 shrink-0 items-center whitespace-nowrap rounded-full border px-3 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                  active
                    ? 'border-primary bg-primary-soft text-primary'
                    : 'border-border bg-background text-muted-foreground hover:text-foreground',
                )}
              >
                {t(`list.filters.statuses.${tab}`)}
              </button>
            )
          })}
        </div>

        <div className="flex flex-wrap items-start gap-2">
          <DisclosurePanel
            title={t('list.filters.dateRange')}
            summary={fromDate || toDate ? t('list.filters.dateRangeActive') : undefined}
            initiallyOpen={Boolean(fromDate || toDate)}
            className="max-w-full flex-1"
          >
            <div className="flex flex-wrap items-end gap-3">
              <div className="space-y-1">
                <Label htmlFor="seller-orders-from" className="text-xs">
                  {t('list.filters.fromDate')}
                </Label>
                <input
                  id="seller-orders-from"
                  type="date"
                  value={fromDate}
                  onChange={(e) => {
                    setFromDate(e.target.value)
                    setPage(1)
                  }}
                  className="block h-9 rounded-md border border-input bg-card px-3 text-sm focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="seller-orders-to" className="text-xs">
                  {t('list.filters.toDate')}
                </Label>
                <input
                  id="seller-orders-to"
                  type="date"
                  value={toDate}
                  onChange={(e) => {
                    setToDate(e.target.value)
                    setPage(1)
                  }}
                  className="block h-9 rounded-md border border-input bg-card px-3 text-sm focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>
            </div>
          </DisclosurePanel>
          {hasActiveFilters && (
            <Button type="button" variant="ghost" size="sm" onClick={handleClearFilters}>
              {t('list.filters.clearFilters')}
            </Button>
          )}
        </div>

        {hasInvalidDateRange && (
          <p
            role="alert"
            className="flex items-center gap-2 rounded-md border border-status-danger-border bg-status-danger px-3 py-2 text-xs font-medium text-status-danger-foreground"
          >
            <AlertTriangle aria-hidden="true" className="size-4 shrink-0" />
            <span>{t('list.filters.invalidDateRange')}</span>
          </p>
        )}
      </section>

      {isForbiddenShop ? (
        <section
          role="alert"
          className="flex flex-col items-center gap-3 rounded-lg border border-status-danger-border bg-status-danger p-8 text-center text-status-danger-foreground"
        >
          <ShieldAlert aria-hidden="true" className="size-10" />
          <h2 className="text-lg font-semibold">{t('common.forbiddenTitle')}</h2>
          <p className="max-w-md text-sm">{t('common.forbiddenDescription')}</p>
        </section>
      ) : ordersQuery.isLoading ? (
        <SellerOrdersSkeleton />
      ) : ordersQuery.isError ? (
        <ServiceFallbackBanner
          message={ordersQuery.error instanceof ApiError ? ordersQuery.error.message : t('list.loadError')}
          onRetry={() => void ordersQuery.refetch()}
          isRetrying={ordersQuery.isFetching}
        />
      ) : visibleOrders.length === 0 ? (
        <section className="flex flex-col items-center gap-3 rounded-lg border border-border bg-card px-6 py-12 text-center shadow-xs">
          <div className="flex size-14 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <ClipboardList aria-hidden="true" className="size-7" />
          </div>
          <h2 className="text-lg font-semibold">{t('list.emptyTitle')}</h2>
          <p className="max-w-md text-sm text-muted-foreground">
            {hasActiveFilters ? t('list.emptyFilteredDescription') : t('list.emptyDescription')}
          </p>
          {hasActiveFilters && (
            <Button type="button" variant="outline" size="sm" onClick={handleClearFilters}>
              {t('list.filters.clearFilters')}
            </Button>
          )}
        </section>
      ) : (
        <>
          {/* Bảng mật độ cao cho Desktop (≥ 768px) */}
          <TableScroll stickyEnd label={t('list.title')} className="hidden rounded-lg border border-border bg-card shadow-xs md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/40 text-xs font-medium text-muted-foreground">
                <tr>
                  <th className="px-2.5 py-3">{t('list.table.items')}</th>
                  <th className="px-2.5 py-3">{t('list.table.status')}</th>
                  <th className="soa-sticky-col soa-th-muted px-2.5 py-3 text-right whitespace-nowrap">{t('list.table.actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {visibleOrders.map((so) => {
                  const summary = summarizeOrderItems(so.items, t as never)
                  const isAwaiting = so.status === 'AWAITING_CONFIRMATION'

                  return (
                    <tr key={so.sellerOrderId} className="group align-top hover:bg-muted/30">
                      <td className="min-w-72 px-2.5 py-3">
                        {summary.first ? (
                          <div className="flex items-start gap-2.5">
                            <div className="size-10 shrink-0 overflow-hidden rounded border border-border bg-muted">
                              <ProductImage
                                imageRef={summary.first.imageRef}
                                alt={summary.firstLabel}
                                productName={summary.firstLabel}
                                loading="lazy"
                              />
                            </div>
                            <div className="min-w-0 space-y-0.5">
                              <p className="line-clamp-2 font-medium text-foreground">{summary.firstLabel}</p>
                              <p className="text-xs text-muted-foreground">
                                {summary.first.variantLabel} · ×{summary.first.quantity}
                              </p>
                              {summary.extraCount > 0 && (
                                <p className="text-xs font-medium text-primary">
                                  {t('list.table.moreItems', { count: summary.extraCount })}
                                </p>
                              )}
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">{summary.firstLabel}</span>
                        )}
                        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                          <CopyableId
                            value={so.sellerOrderId}
                            display={so.sellerOrderCode}
                            label={t('common.sellerOrderCodeLabel')}
                          />
                          <span className="text-xs text-muted-foreground tabular-nums">{formatDateTime(so.createdAt)}</span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                          <span className="font-semibold whitespace-nowrap text-foreground tabular-nums">
                            {formatVnd(so.totalAmount)}
                          </span>
                          <span className="whitespace-nowrap text-xs text-muted-foreground">
                            {t('list.table.shippingFeeCaption', { fee: formatVnd(so.shippingFee) })}
                          </span>
                        </div>
                      </td>

                      <td className="px-2.5 py-3">
                        <div className="flex flex-col items-start gap-1.5">
                          <StatusBadge status={so.status} />
                          {isAwaiting && so.confirmDueAt && (
                            <SlaCountdownPill
                              label={t('common.confirmSlaShort')}
                              startedAt={resolveConfirmStartedAt(so.createdAt, so.updatedAt, so.confirmDueAt)}
                              deadline={so.confirmDueAt}
                            />
                          )}
                          {so.hasOpenComplaint && (
                            <StatusBadge
                              status="ESCALATED"
                              tone="warning"
                              label={t('common.openComplaintBadge')}
                            />
                          )}
                          {so.refundStatus !== 'NONE' && (
                            <StatusBadge
                              status={so.refundStatus}
                              tone={so.refundStatus === 'FULL' ? 'info' : 'warning'}
                              label={t(`common.refundStatus.${so.refundStatus}` as never, {
                                defaultValue: so.refundStatus,
                              }) as string}
                            />
                          )}
                        </div>
                        <div className="mt-2 space-y-1 text-xs">
                          {so.carrier || so.trackingCode ? (
                            <>
                              {so.carrier && (
                                <p className="flex items-start gap-1 font-medium text-foreground">
                                  <Truck aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                                  <span>{so.carrier}</span>
                                </p>
                              )}
                              {so.trackingCode && (
                                <CopyableId
                                  value={so.trackingCode}
                                  label={t('common.trackingCodeLabel')}
                                  className="max-w-44"
                                />
                              )}
                            </>
                          ) : (
                            <span className="text-muted-foreground">{t('list.table.noTrackingYet')}</span>
                          )}
                        </div>
                      </td>

                      <td className="soa-sticky-col bg-card px-2.5 py-3 text-right whitespace-nowrap group-hover:bg-muted/30">
                        <Button
                          asChild
                          size="sm"
                          variant={isAwaiting ? 'default' : 'outline'}
                        >
                          <Link to={`/seller/orders/${so.sellerOrderId}`}>
                            {isAwaiting ? t('list.table.processAction') : t('list.table.viewDetailAction')}
                          </Link>
                        </Button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </TableScroll>

          {/* Stacked Card List cho Mobile (360px – 767px) */}
          <div className="space-y-3 md:hidden">
            {visibleOrders.map((so) => {
              const summary = summarizeOrderItems(so.items, t as never)
              const isAwaiting = so.status === 'AWAITING_CONFIRMATION'

              return (
                <article
                  key={so.sellerOrderId}
                  className="space-y-3 rounded-lg border border-border bg-card p-4 shadow-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <CopyableId
                        value={so.sellerOrderId}
                        display={so.sellerOrderCode}
                        label={t('common.sellerOrderCodeLabel')}
                      />
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {formatDateTime(so.createdAt)}
                      </p>
                    </div>
                    <StatusBadge status={so.status} />
                  </div>

                  {isAwaiting && so.confirmDueAt && (
                    <div>
                      <SlaCountdownPill
                        label={t('common.confirmSlaShort')}
                        startedAt={resolveConfirmStartedAt(so.createdAt, so.updatedAt, so.confirmDueAt)}
                        deadline={so.confirmDueAt}
                      />
                    </div>
                  )}

                  {summary.first && (
                    <div className="flex items-start gap-2.5 border-t border-border pt-3">
                      <div className="size-12 shrink-0 overflow-hidden rounded border border-border bg-muted">
                        <ProductImage
                          imageRef={summary.first.imageRef}
                          alt={summary.firstLabel}
                          productName={summary.firstLabel}
                          loading="lazy"
                        />
                      </div>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p className="line-clamp-2 text-sm font-medium">{summary.firstLabel}</p>
                        <p className="text-xs text-muted-foreground">
                          {summary.first.variantLabel} · ×{summary.first.quantity}
                        </p>
                        {summary.extraCount > 0 && (
                          <p className="text-xs font-medium text-primary">
                            {t('list.table.moreItems', { count: summary.extraCount })}
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                    <div className="tabular-nums">
                      <p className="text-sm font-semibold text-foreground">{formatVnd(so.totalAmount)}</p>
                      <p className="text-xs text-muted-foreground">
                        {t('list.table.shippingFeeCaption', { fee: formatVnd(so.shippingFee) })}
                      </p>
                    </div>
                    <Button asChild size="sm" variant={isAwaiting ? 'default' : 'outline'}>
                      <Link to={`/seller/orders/${so.sellerOrderId}`}>
                        {isAwaiting ? t('list.table.processAction') : t('list.table.viewDetailAction')}
                      </Link>
                    </Button>
                  </div>
                </article>
              )
            })}
          </div>

          {totalItems > 0 && (
            <nav
              aria-label={t('list.pagination.summary', {
                page,
                totalPages,
                total: formatNumber(totalItems),
              })}
              className="flex flex-col items-center justify-between gap-3 pt-2 text-sm sm:flex-row"
            >
              <span className="text-xs text-muted-foreground tabular-nums">
                {t('list.pagination.showingRange', {
                  from: (page - 1) * PAGE_LIMIT + 1,
                  to: Math.min(page * PAGE_LIMIT, totalItems),
                  total: formatNumber(totalItems),
                })}
              </span>

              <div className="flex items-center gap-2">
                <div className="inline-flex items-center gap-1 tabular-nums">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-label={t('list.pagination.prev')}
                    disabled={page <= 1 || ordersQuery.isFetching}
                    onClick={() => handlePageChange(page - 1)}
                    className="size-8 p-0"
                  >
                    <ChevronLeft aria-hidden="true" />
                  </Button>

                  {buildPageNumbers(page, totalPages).map((item, idx) =>
                    item === 'ellipsis' ? (
                      <span
                        key={`ellipsis-${idx}`}
                        aria-hidden="true"
                        className="px-1.5 text-xs text-muted-foreground select-none"
                      >
                        …
                      </span>
                    ) : (
                      <Button
                        key={item}
                        type="button"
                        size="sm"
                        variant={item === page ? 'default' : 'ghost'}
                        aria-current={item === page ? 'page' : undefined}
                        disabled={ordersQuery.isFetching}
                        onClick={() => handlePageChange(item)}
                        className="size-8 p-0"
                      >
                        {item}
                      </Button>
                    ),
                  )}

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-label={t('list.pagination.next')}
                    disabled={page >= totalPages || ordersQuery.isFetching}
                    onClick={() => handlePageChange(page + 1)}
                    className="size-8 p-0"
                  >
                    <ChevronRight aria-hidden="true" />
                  </Button>
                </div>

                <form onSubmit={handleJumpPageSubmit} className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                  <label htmlFor="seller-orders-jump-page">{t('list.pagination.jumpToPage')}</label>
                  <input
                    id="seller-orders-jump-page"
                    type="number"
                    min={1}
                    max={totalPages}
                    value={jumpPageInput}
                    onChange={(event) => setJumpPageInput(event.target.value)}
                    placeholder={String(page)}
                    className="h-8 w-14 rounded-md border border-input bg-card px-2 text-center text-xs text-foreground tabular-nums focus-visible:outline-2 focus-visible:outline-ring"
                  />
                </form>
              </div>
            </nav>
          )}
        </>
      )}
    </div>
  )
}
