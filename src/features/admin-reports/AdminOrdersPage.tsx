import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Download, Inbox, Search, X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CopyableId, ServiceFallbackBanner, SyncTimestampBadge } from '@/components/shared'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { StatusBadge } from '@/components/ui/status-badge'
import { TableScroll } from '@/components/ui/table-scroll'
import { exportPaginatedToCsv } from '@/lib/csv-export'
import { formatDateTime, formatVnd } from '@/lib/format'
import { AdminOrderDetailSheet } from './AdminOrderDetailSheet'
import { adminReportsKeys, listAdminOrders, UUID_RE, type AdminOrdersFilter } from './api'
import { PaginationBar } from './components'

const ORDER_STATUSES = ['PENDING_PAYMENT', 'PAID', 'COMPLETED', 'CANCELLED'] as const
type LookupField = 'orderId' | 'buyerId'
const PAGE_SIZE = 20

/**
 * A9 `/admin/orders` — Giám sát danh sách đơn hàng toàn sàn (Read Model SVC-RPT, ADMINISTRATOR | CS).
 */
export function AdminOrdersPage() {
  const { t } = useTranslation('adminReports')
  const { t: tStatus } = useTranslation('status')

  const [status, setStatus] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [appliedQ, setAppliedQ] = useState('')
  const [lookupField, setLookupField] = useState<LookupField>('orderId')
  const [uuidInput, setUuidInput] = useState('')
  const [appliedUuid, setAppliedUuid] = useState<{ field: LookupField; value: string } | null>(null)
  const [uuidError, setUuidError] = useState<string | null>(null)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(1)
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null)
  const [exportingCsv, setExportingCsv] = useState(false)
  const [exportWarning, setExportWarning] = useState<string | null>(null)

  const rangeValid = !from || !to || from <= to

  const filter: AdminOrdersFilter = {
    status: status || undefined,
    q: appliedQ || undefined,
    ...(appliedUuid ? { [appliedUuid.field]: appliedUuid.value } : {}),
    from: from || undefined,
    to: to || undefined,
    page,
    pageSize: PAGE_SIZE,
  }

  const ordersQuery = useQuery({
    queryKey: adminReportsKeys.orders(filter),
    queryFn: ({ signal }) => listAdminOrders(filter, signal),
    enabled: rangeValid,
    placeholderData: keepPreviousData,
    retry: false,
  })

  function handleSubmitFilters(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmedUuid = uuidInput.trim()
    if (trimmedUuid && !UUID_RE.test(trimmedUuid)) {
      setUuidError(t('common.invalidUuid'))
      return
    }
    setUuidError(null)
    setAppliedQ(searchInput.trim())
    setAppliedUuid(trimmedUuid ? { field: lookupField, value: trimmedUuid } : null)
    setPage(1)
  }

  function handleResetFilters() {
    setStatus('')
    setSearchInput('')
    setAppliedQ('')
    setUuidInput('')
    setAppliedUuid(null)
    setUuidError(null)
    setFrom('')
    setTo('')
    setPage(1)
  }

  const orders = ordersQuery.data?.data ?? []

  async function handleExportCsv() {
    setExportWarning(null)
    setExportingCsv(true)
    try {
      const baseFilter: AdminOrdersFilter = {
        status: status || undefined,
        q: appliedQ || undefined,
        ...(appliedUuid ? { [appliedUuid.field]: appliedUuid.value } : {}),
        from: from || undefined,
        to: to || undefined,
      }
      const res = await exportPaginatedToCsv({
        filename: 'don-hang-toan-san.csv',
        knownTotalCount: ordersQuery.data?.pagination?.totalItems,
        fetchPage: (targetPage, targetPageSize) =>
          listAdminOrders({ ...baseFilter, page: targetPage, pageSize: targetPageSize }),
        columns: [
          { header: 'Mã đơn', value: (o) => o.orderCode },
          { header: 'Order ID', value: (o) => o.orderId },
          { header: 'Người mua', value: (o) => o.buyerName || o.buyerEmail || 'Người dùng đã xóa' },
          { header: 'Email người mua', value: (o) => o.buyerEmail ?? '' },
          { header: 'Trạng thái', value: (o) => o.status },
          { header: 'Tổng tiền (VND)', value: (o) => o.grandTotal },
          { header: 'Gói hàng', value: (o) => (o.sellerOrders ?? []).map((s) => s.sellerOrderCode || s.sellerOrderId).join('; ') },
          { header: 'Tạo lúc', value: (o) => o.createdAt },
          { header: 'Thanh toán lúc', value: (o) => o.paidAt ?? '' },
        ],
      })
      if (res.status === 'too_large') {
        setExportWarning(t('common.exportTooLarge', { max: res.maxRows }))
      }
    } catch {
      setExportWarning(t('common.exportError'))
    } finally {
      setExportingCsv(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">{t('orders.title')}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t('orders.subtitle')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="xs"
            variant="outline"
            disabled={orders.length === 0 || exportingCsv}
            onClick={() => void handleExportCsv()}
          >
            <Download aria-hidden="true" className="size-3.5" />
            {exportingCsv ? t('common.exportingCsv') : t('common.exportCsv')}
          </Button>
          <SyncTimestampBadge
            syncedAt={ordersQuery.data?.syncedAt ?? null}
            onRefresh={() => void ordersQuery.refetch()}
            isRefreshing={ordersQuery.isFetching}
          />
        </div>
      </div>
      {exportWarning && (
        <p role="alert" className="rounded-lg border border-status-warning-border bg-status-warning px-4 py-2 text-xs text-status-warning-foreground">
          {exportWarning}
        </p>
      )}

      <section className="soa-surface space-y-4 p-4 sm:p-5">
        <form onSubmit={handleSubmitFilters} className="space-y-3">
          <div className="grid grid-cols-1 items-start gap-2.5 sm:grid-cols-2 2xl:grid-cols-4">
            <div className="relative flex">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <input
                type="search"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                aria-label={t('orders.filters.searchCode')}
                placeholder={t('orders.filters.searchCode')}
                className="soa-input-sm pl-9"
              />
            </div>

            <select
              aria-label={t('orders.filters.statusLabel')}
              value={status}
              onChange={(event) => {
                setStatus(event.target.value)
                setPage(1)
              }}
              className="soa-input-sm"
            >
              <option value="">{`${t('orders.filters.statusLabel')}: ${t('common.all')}`}</option>
              {ORDER_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {tStatus(st)}
                </option>
              ))}
            </select>

            <div className="flex flex-col gap-1.5 sm:flex-row">
              <select
                aria-label={t('orders.filters.lookupType')}
                value={lookupField}
                onChange={(event) => setLookupField(event.target.value as LookupField)}
                className="h-9 rounded-md border border-input bg-background px-2 text-xs"
              >
                <option value="orderId">{t('orders.filters.orderId')}</option>
                <option value="buyerId">{t('orders.filters.buyerId')}</option>
              </select>
              <input
                type="search"
                value={uuidInput}
                onChange={(event) => {
                  setUuidInput(event.target.value)
                  if (uuidError) setUuidError(null)
                }}
                aria-label={t('orders.filters.lookupPlaceholder')}
                placeholder={t('orders.filters.lookupPlaceholder')}
                className="h-9 min-w-0 flex-1 rounded-md border border-input bg-background px-2.5 font-mono text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <input
                type="date"
                aria-label={t('common.fromDate')}
                value={from}
                onChange={(event) => {
                  setFrom(event.target.value)
                  setPage(1)
                }}
                className="h-9 w-full min-w-0 rounded-md border border-input bg-background px-2 text-xs sm:w-auto sm:min-w-36 sm:flex-1"
              />
              <input
                type="date"
                aria-label={t('common.toDate')}
                value={to}
                onChange={(event) => {
                  setTo(event.target.value)
                  setPage(1)
                }}
                className="h-9 w-full min-w-0 rounded-md border border-input bg-background px-2 text-xs sm:w-auto sm:min-w-36 sm:flex-1"
              />
              <Button type="submit" size="sm" variant="default" className="shrink-0">
                {t('common.applyFilter')}
              </Button>
              <Button type="button" size="sm" variant="ghost" className="shrink-0" onClick={handleResetFilters}>
                <X aria-hidden="true" />
                {t('common.clearFilter')}
              </Button>
            </div>
          </div>

          {uuidError && <p className="text-xs text-status-danger-foreground">{uuidError}</p>}
          {!rangeValid && <p className="text-xs text-status-danger-foreground">{t('common.invalidDateRange')}</p>}
        </form>

        {ordersQuery.isError ? (
          <ServiceFallbackBanner
            message={t('orders.loadError')}
            onRetry={() => void ordersQuery.refetch()}
            isRetrying={ordersQuery.isFetching}
          />
        ) : ordersQuery.isPending ? (
          <div className="space-y-2.5">
            {Array.from({ length: 5 }, (_, i) => (
              <Skeleton key={i} className="h-16 rounded-lg" />
            ))}
          </div>
        ) : orders.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
            <Inbox aria-hidden="true" className="size-8" />
            <p className="font-medium text-foreground">{t('orders.emptyTitle')}</p>
            <p className="text-xs">{t('orders.emptyHint')}</p>
          </div>
        ) : (
          <>
            <TableScroll label={t('orders.title')} className="hidden rounded-lg border border-border md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-muted/40 text-xs font-medium text-muted-foreground">
                  <tr>
                    <th scope="col" className="px-2.5 py-2.5">{t('orders.cols.order')}</th>
                    <th scope="col" className="px-2.5 py-2.5">{t('orders.cols.status')}</th>
                    <th scope="col" className="px-2.5 py-2.5 text-right">{t('orders.cols.grandTotal')}</th>
                    <th scope="col" className="px-2.5 py-2.5">{t('orders.cols.sellerOrders')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {orders.map((order) => (
                    <tr
                      key={order.orderId}
                      onClick={() => setSelectedOrderId(order.orderId)}
                      className="cursor-pointer hover:bg-muted/30"
                    >
                      <td className="px-2.5 py-3 align-top" onClick={(event) => event.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => setSelectedOrderId(order.orderId)}
                          className="font-mono font-semibold text-primary hover:underline"
                        >
                          {order.orderCode || t('common.none')}
                        </button>
                        <div className="mt-1 text-xs text-muted-foreground whitespace-nowrap tabular-nums">
                          <p>{t('orders.createdAt', { time: formatDateTime(order.createdAt) })}</p>
                          {order.paidAt && <p>{t('orders.paidAt', { time: formatDateTime(order.paidAt) })}</p>}
                        </div>
                        <div className="mt-1.5 flex flex-col items-start gap-1">
                          <CopyableId
                            value={order.orderId}
                            label={order.orderCode || order.orderId}
                            className="max-w-40"
                          />
                          {order.buyerName || order.buyerEmail ? (
                            <div className="space-y-0.5 text-xs">
                              <p className="font-medium text-foreground">{order.buyerName || 'Người dùng đã xóa'}</p>
                              {order.buyerEmail && <p className="text-muted-foreground">{order.buyerEmail}</p>}
                              <CopyableId value={order.buyerId} label={order.buyerEmail || t('orders.buyerLabel')} className="max-w-40" />
                            </div>
                          ) : (
                            <div className="space-y-0.5 text-xs">
                              <p className="font-medium text-muted-foreground">Người dùng đã xóa</p>
                              <CopyableId value={order.buyerId} label={t('orders.buyerLabel')} className="max-w-40" />
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="px-2.5 py-3 align-top">
                        <StatusBadge status={order.status} />
                      </td>
                      <td className="px-2.5 py-3 text-right align-top font-semibold whitespace-nowrap tabular-nums">
                        {formatVnd(order.grandTotal)}
                      </td>
                      <td className="px-2.5 py-3 align-top">
                        <div className="flex flex-wrap gap-1.5">
                          {(order.sellerOrders ?? []).map((so) => (
                            <span
                              key={so.sellerOrderId}
                              className="inline-flex flex-col gap-0.5 rounded-md border border-border bg-muted/40 px-2 py-1 text-xs"
                            >
                              <span className="inline-flex flex-wrap items-center gap-1.5">
                                <span className="font-mono font-medium text-foreground">
                                  {so.sellerOrderCode || so.sellerOrderId.slice(0, 8)}
                                </span>
                                {so.shopName && <span className="text-muted-foreground">· {so.shopName}</span>}
                                {typeof so.totalAmount === 'number' && so.totalAmount > 0 && (
                                  <span className="font-medium whitespace-nowrap tabular-nums">{formatVnd(so.totalAmount)}</span>
                                )}
                              </span>
                              {so.status && <StatusBadge status={so.status} />}
                            </span>
                          ))}
                        </div>
                        <Button
                          type="button"
                          size="xs"
                          variant="link"
                          className="mt-1 h-auto p-0 text-xs"
                          onClick={(event) => {
                            event.stopPropagation()
                            setSelectedOrderId(order.orderId)
                          }}
                        >
                          {t('orders.viewDetail')}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableScroll>

            <div className="space-y-3 md:hidden">
              {orders.map((order) => (
                <article key={order.orderId} className="space-y-2 rounded-lg border border-border p-3.5 text-sm">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => setSelectedOrderId(order.orderId)}
                        className="font-mono font-semibold text-primary hover:underline"
                      >
                        {order.orderCode || t('common.none')}
                      </button>
                      <CopyableId value={order.orderId} label={order.orderId} />
                    </div>
                    <StatusBadge status={order.status} />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {order.buyerName || 'Người dùng đã xóa'}
                    {order.buyerEmail ? ` · ${order.buyerEmail}` : ''}
                  </p>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">{formatDateTime(order.createdAt)}</span>
                    <span className="font-semibold tabular-nums">{formatVnd(order.grandTotal)}</span>
                  </div>
                  {(order.sellerOrders ?? []).length > 0 && (
                    <div className="flex flex-col gap-1 pt-1">
                      {(order.sellerOrders ?? []).map((so) => (
                        <span
                          key={so.sellerOrderId}
                          className="inline-flex flex-wrap items-center gap-1 rounded border border-border bg-muted/40 px-1.5 py-0.5 text-xs"
                        >
                          <span className="font-mono">{so.sellerOrderCode || so.sellerOrderId.slice(0, 8)}</span>
                          {so.shopName && <span className="text-muted-foreground">· {so.shopName}</span>}
                          {so.status && <StatusBadge status={so.status} />}
                        </span>
                      ))}
                    </div>
                  )}
                </article>
              ))}
            </div>
          </>
        )}

        <PaginationBar pagination={ordersQuery.data?.pagination} onPageChange={setPage} />
      </section>

      <AdminOrderDetailSheet
        orderId={selectedOrderId}
        onOpenChange={(open) => {
          if (!open) setSelectedOrderId(null)
        }}
      />
    </div>
  )
}
