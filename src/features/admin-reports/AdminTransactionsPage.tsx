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
import { adminReportsKeys, listAdminTransactions, UUID_RE, type AdminTransactionsFilter } from './api'
import { PaginationBar } from './components'

const TX_STATUSES = ['INITIATED', 'PENDING', 'SUCCEEDED', 'FAILED', 'EXPIRED'] as const
const PAGE_SIZE = 20

/**
 * A9 `/admin/transactions` — Giám sát giao dịch thanh toán toàn sàn (Read Model SVC-RPT, ADMINISTRATOR | CS).
 */
export function AdminTransactionsPage() {
  const { t } = useTranslation('adminReports')
  const { t: tStatus } = useTranslation('status')

  const [status, setStatus] = useState('')
  const [gatewayRefInput, setGatewayRefInput] = useState('')
  const [appliedGatewayRef, setAppliedGatewayRef] = useState('')
  const [orderIdInput, setOrderIdInput] = useState('')
  const [appliedOrderId, setAppliedOrderId] = useState('')
  const [uuidError, setUuidError] = useState<string | null>(null)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(1)
  const [exportingCsv, setExportingCsv] = useState(false)
  const [exportWarning, setExportWarning] = useState<string | null>(null)

  const rangeValid = !from || !to || from <= to

  const filter: AdminTransactionsFilter = {
    status: status || undefined,
    gatewayRef: appliedGatewayRef || undefined,
    orderId: appliedOrderId || undefined,
    from: from || undefined,
    to: to || undefined,
    page,
    pageSize: PAGE_SIZE,
  }

  const txQuery = useQuery({
    queryKey: adminReportsKeys.transactions(filter),
    queryFn: ({ signal }) => listAdminTransactions(filter, signal),
    enabled: rangeValid,
    placeholderData: keepPreviousData,
    retry: false,
  })

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmedOrderId = orderIdInput.trim()
    if (trimmedOrderId && !UUID_RE.test(trimmedOrderId)) {
      setUuidError(t('common.invalidUuid'))
      return
    }
    setUuidError(null)
    setAppliedGatewayRef(gatewayRefInput.trim())
    setAppliedOrderId(trimmedOrderId)
    setPage(1)
  }

  function handleReset() {
    setStatus('')
    setGatewayRefInput('')
    setAppliedGatewayRef('')
    setOrderIdInput('')
    setAppliedOrderId('')
    setUuidError(null)
    setFrom('')
    setTo('')
    setPage(1)
  }

  const transactions = txQuery.data?.data ?? []

  async function handleExportCsv() {
    setExportWarning(null)
    setExportingCsv(true)
    try {
      const baseFilter: AdminTransactionsFilter = {
        status: status || undefined,
        gatewayRef: appliedGatewayRef || undefined,
        orderId: appliedOrderId || undefined,
        from: from || undefined,
        to: to || undefined,
      }
      const res = await exportPaginatedToCsv({
        filename: 'giao-dich-thanh-toan.csv',
        knownTotalCount: txQuery.data?.pagination?.totalItems,
        fetchPage: (targetPage, targetPageSize) =>
          listAdminTransactions({ ...baseFilter, page: targetPage, pageSize: targetPageSize }),
        columns: [
          { header: 'Payment ID', value: (tx) => tx.paymentId },
          { header: 'Order ID', value: (tx) => tx.orderId },
          { header: 'Mã tham chiếu cổng', value: (tx) => tx.gatewayRef },
          { header: 'Trạng thái', value: (tx) => tx.status },
          { header: 'Số tiền (VND)', value: (tx) => tx.amount },
          { header: 'Đã hoàn (VND)', value: (tx) => tx.refundedTotal },
          { header: 'Tạo lúc', value: (tx) => tx.createdAt },
          { header: 'Hoàn tất lúc', value: (tx) => tx.completedAt ?? '' },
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
          <h1 className="text-2xl font-bold tracking-tight text-foreground">{t('transactions.title')}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t('transactions.subtitle')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="xs"
            variant="outline"
            disabled={transactions.length === 0 || exportingCsv}
            onClick={() => void handleExportCsv()}
          >
            <Download aria-hidden="true" className="size-3.5" />
            {exportingCsv ? t('common.exportingCsv') : t('common.exportCsv')}
          </Button>
          <SyncTimestampBadge
            syncedAt={txQuery.data?.syncedAt ?? null}
            onRefresh={() => void txQuery.refetch()}
            isRefreshing={txQuery.isFetching}
          />
        </div>
      </div>
      {exportWarning && (
        <p role="alert" className="rounded-lg border border-status-warning-border bg-status-warning px-4 py-2 text-xs text-status-warning-foreground">
          {exportWarning}
        </p>
      )}

      <section className="soa-surface space-y-4 p-4 sm:p-5">
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-1 items-start gap-2.5 sm:grid-cols-2 2xl:grid-cols-4">
            <div className="relative flex">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <input
                type="search"
                value={gatewayRefInput}
                onChange={(event) => setGatewayRefInput(event.target.value)}
                aria-label={t('transactions.filters.gatewayRef')}
                placeholder={t('transactions.filters.gatewayRef')}
                className="soa-input-sm pl-9 font-mono text-xs"
              />
            </div>

            <select
              aria-label={t('transactions.filters.statusLabel')}
              value={status}
              onChange={(event) => {
                setStatus(event.target.value)
                setPage(1)
              }}
              className="soa-input-sm"
            >
              <option value="">{`${t('transactions.filters.statusLabel')}: ${t('common.all')}`}</option>
              {TX_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {tStatus(st)}
                </option>
              ))}
            </select>

            <input
              type="search"
              value={orderIdInput}
              onChange={(event) => {
                setOrderIdInput(event.target.value)
                if (uuidError) setUuidError(null)
              }}
              aria-label={t('transactions.filters.orderId')}
              placeholder={t('transactions.filters.orderId')}
              className="h-9 rounded-md border border-input bg-background px-3 font-mono text-xs"
            />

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
              <Button type="button" size="sm" variant="ghost" className="shrink-0" onClick={handleReset}>
                <X aria-hidden="true" />
                {t('common.clearFilter')}
              </Button>
            </div>
          </div>

          {uuidError && <p className="text-xs text-status-danger-foreground">{uuidError}</p>}
          {!rangeValid && <p className="text-xs text-status-danger-foreground">{t('common.invalidDateRange')}</p>}
        </form>

        {txQuery.isError ? (
          <ServiceFallbackBanner
            message={t('transactions.loadError')}
            onRetry={() => void txQuery.refetch()}
            isRetrying={txQuery.isFetching}
          />
        ) : txQuery.isPending ? (
          <div className="space-y-2.5">
            {Array.from({ length: 5 }, (_, i) => (
              <Skeleton key={i} className="h-16 rounded-lg" />
            ))}
          </div>
        ) : transactions.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
            <Inbox aria-hidden="true" className="size-8" />
            <p className="font-medium text-foreground">{t('transactions.emptyTitle')}</p>
            <p className="text-xs">{t('transactions.emptyHint')}</p>
          </div>
        ) : (
          <>
            <TableScroll label={t('transactions.title')} className="hidden rounded-lg border border-border md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-muted/40 text-xs font-medium text-muted-foreground">
                  <tr>
                    <th scope="col" className="px-2.5 py-2.5">{t('transactions.cols.payment')}</th>
                    <th scope="col" className="px-2.5 py-2.5">{t('transactions.cols.gatewayRef')}</th>
                    <th scope="col" className="px-2.5 py-2.5">{t('transactions.cols.status')}</th>
                    <th scope="col" className="px-2.5 py-2.5 text-right">{t('transactions.cols.amount')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {transactions.map((tx) => (
                    <tr key={tx.paymentId} className="hover:bg-muted/30">
                      <td className="px-2.5 py-3 align-top">
                        <div className="flex flex-col items-start gap-1">
                          <CopyableId value={tx.paymentId} label={t('transactions.paymentLabel')} className="max-w-40" />
                          <CopyableId value={tx.orderId} label={t('transactions.orderLabel')} className="max-w-40" />
                        </div>
                        <div className="mt-1.5 text-xs text-muted-foreground whitespace-nowrap tabular-nums">
                          <p>{t('transactions.createdAt', { time: formatDateTime(tx.createdAt) })}</p>
                          {tx.completedAt && (
                            <p>{t('transactions.completedAt', { time: formatDateTime(tx.completedAt) })}</p>
                          )}
                        </div>
                      </td>
                      <td className="px-2.5 py-3 align-top">
                        {tx.gatewayRef ? (
                          <CopyableId
                            value={tx.gatewayRef}
                            label={t('transactions.cols.gatewayRef')}
                            className="max-w-36 font-mono text-xs"
                          />
                        ) : (
                          t('common.none')
                        )}
                      </td>
                      <td className="px-2.5 py-3 align-top">
                        <StatusBadge status={tx.status} />
                      </td>
                      <td className="px-2.5 py-3 text-right align-top tabular-nums">
                        <p className="font-semibold whitespace-nowrap">{formatVnd(tx.amount)}</p>
                        <p className="text-xs whitespace-nowrap text-muted-foreground">
                          {t('transactions.cols.refunded')}: {formatVnd(tx.refundedTotal)}
                        </p>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableScroll>

            <div className="space-y-3 md:hidden">
              {transactions.map((tx) => (
                <article key={tx.paymentId} className="space-y-2 rounded-lg border border-border p-3.5 text-sm">
                  <div className="flex items-start justify-between gap-2">
                    <span className="min-w-0 truncate font-mono text-xs font-semibold" title={tx.gatewayRef || undefined}>
                      {tx.gatewayRef || t('common.none')}
                    </span>
                    <StatusBadge status={tx.status} className="shrink-0" />
                  </div>
                  <CopyableId value={tx.paymentId} label={tx.paymentId} />
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className="text-muted-foreground">{formatDateTime(tx.createdAt)}</span>
                    <span className="font-semibold text-foreground">{formatVnd(tx.amount)}</span>
                  </div>
                </article>
              ))}
            </div>
          </>
        )}

        <PaginationBar pagination={txQuery.data?.pagination} onPageChange={setPage} />
      </section>
    </div>
  )
}
