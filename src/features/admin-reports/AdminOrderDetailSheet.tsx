import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, Clock, CreditCard, MapPin, Package, Truck } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { CopyableId, ServiceFallbackBanner } from '@/components/shared'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { StatusBadge } from '@/components/ui/status-badge'
import { formatDateTime, formatVnd } from '@/lib/format'
import { adminReportsKeys, getAdminOrderDetail } from './api'

type AdminOrderDetailSheetProps = {
  orderId: string | null
  onOpenChange: (open: boolean) => void
}

/** Drawer chi tiết đơn hàng tổng hợp cho Quản trị viên & CSKH (REQ-QOL-016). */
export function AdminOrderDetailSheet({ orderId, onOpenChange }: AdminOrderDetailSheetProps) {
  const { t } = useTranslation('adminReports')

  const detailQuery = useQuery({
    queryKey: adminReportsKeys.orderDetail(orderId ?? ''),
    queryFn: ({ signal }) => getAdminOrderDetail(orderId!, signal),
    enabled: Boolean(orderId),
    retry: false,
  })

  const detail = detailQuery.data

  return (
    <Sheet open={Boolean(orderId)} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full gap-0 overflow-y-auto sm:max-w-2xl">
        <SheetHeader className="border-b border-border">
          <SheetTitle>
            {t('orders.detail.title', { code: detail?.orderCode || orderId?.slice(0, 8) || '' })}
          </SheetTitle>
          <SheetDescription>{t('orders.detail.subtitle')}</SheetDescription>
        </SheetHeader>

        <div className="flex flex-col gap-5 p-4 text-sm">
          {detailQuery.isPending ? (
            <div className="space-y-3">
              <Skeleton className="h-20 w-full rounded-lg" />
              <Skeleton className="h-32 w-full rounded-lg" />
              <Skeleton className="h-24 w-full rounded-lg" />
            </div>
          ) : detailQuery.isError || !detail ? (
            <ServiceFallbackBanner
              message={t('orders.detail.loadError')}
              onRetry={() => void detailQuery.refetch()}
              isRetrying={detailQuery.isFetching}
            />
          ) : (
            <>
              {detail.degraded && (
                <div
                  role="status"
                  className="flex items-start gap-2 rounded-lg border border-status-warning-border bg-status-warning p-3 text-xs text-status-warning-foreground"
                >
                  <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                  <span>{t('orders.detail.degradedNotice')}</span>
                </div>
              )}

              <section className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-border bg-background p-3.5">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-base font-semibold text-foreground">{detail.orderCode}</span>
                    <StatusBadge status={detail.status} />
                  </div>
                  <CopyableId value={detail.orderId} display={detail.orderId.slice(0, 13) + '…'} label="Order ID" />
                </div>
                <div className="space-y-0.5 text-right text-xs text-muted-foreground tabular-nums">
                  <p>{t('orders.createdAt', { time: formatDateTime(detail.createdAt) })}</p>
                  {detail.paidAt && <p>{t('orders.paidAt', { time: formatDateTime(detail.paidAt) })}</p>}
                  {detail.paymentDueAt && (
                    <p>
                      {t('orders.detail.paymentDueAt')}: {formatDateTime(detail.paymentDueAt)}
                    </p>
                  )}
                </div>
              </section>

              <div className="grid gap-3 sm:grid-cols-2">
                <section className="space-y-1.5 rounded-lg border border-border p-3.5">
                  <h3 className="flex items-center gap-1.5 font-semibold text-foreground">
                    <MapPin aria-hidden="true" className="size-4 text-primary" />
                    {t('orders.detail.buyerSection')}
                  </h3>
                  <p className="font-medium text-foreground">{detail.buyerName || 'Người dùng đã xóa'}</p>
                  {detail.buyerEmail && <p className="text-xs text-muted-foreground">{detail.buyerEmail}</p>}
                  <CopyableId value={detail.buyerId} display={detail.buyerId.slice(0, 8) + '…'} label="Buyer ID" />
                  {detail.deliveryAddress && (
                    <p className="pt-1 text-xs text-muted-foreground">
                      {detail.deliveryAddress.contactName || 'Người dùng đã xóa'}
                      {detail.deliveryAddress.phone ? ` · ${detail.deliveryAddress.phone}` : ''}
                      <br />
                      {[
                        detail.deliveryAddress.line,
                        detail.deliveryAddress.ward,
                        detail.deliveryAddress.district,
                        detail.deliveryAddress.province,
                      ]
                        .filter(Boolean)
                        .join(', ')}
                    </p>
                  )}
                </section>

                <section className="space-y-1.5 rounded-lg border border-border p-3.5">
                  <h3 className="font-semibold text-foreground">{t('orders.detail.totalsSection')}</h3>
                  <dl className="space-y-1 text-xs">
                    {typeof detail.itemsTotal === 'number' && detail.itemsTotal > 0 && (
                      <div className="flex justify-between gap-2">
                        <dt className="text-muted-foreground">{t('orders.detail.itemsTotal')}</dt>
                        <dd className="tabular-nums">{formatVnd(detail.itemsTotal)}</dd>
                      </div>
                    )}
                    {typeof detail.shippingTotal === 'number' && detail.shippingTotal > 0 && (
                      <div className="flex justify-between gap-2">
                        <dt className="text-muted-foreground">{t('orders.detail.shippingTotal')}</dt>
                        <dd className="tabular-nums">{formatVnd(detail.shippingTotal)}</dd>
                      </div>
                    )}
                    <div className="flex justify-between gap-2 border-t border-border pt-1.5 text-sm font-semibold">
                      <dt>{t('orders.detail.grandTotal')}</dt>
                      <dd className="tabular-nums">{formatVnd(detail.grandTotal)}</dd>
                    </div>
                  </dl>
                </section>
              </div>

              <section className="space-y-2.5">
                <h3 className="flex items-center gap-1.5 font-semibold text-foreground">
                  <Package aria-hidden="true" className="size-4 text-primary" />
                  {t('orders.detail.packagesSection', { count: detail.sellerOrders?.length ?? 0 })}
                </h3>
                {(detail.sellerOrders ?? []).map((so) => (
                  <article key={so.sellerOrderId} className="space-y-2 rounded-lg border border-border p-3.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-semibold text-foreground">
                            {so.sellerOrderCode || so.sellerOrderId.slice(0, 8)}
                          </span>
                          <StatusBadge status={so.status} />
                        </div>
                        <p className="text-xs font-medium text-muted-foreground">
                          {so.shopName || so.shopId?.slice(0, 8) || t('common.none')}
                        </p>
                      </div>
                      <span className="font-semibold tabular-nums">{formatVnd(so.totalAmount)}</span>
                    </div>

                    {so.trackingCode && (
                      <p className="text-xs text-muted-foreground">
                        {t('orders.detail.carrier')}: <span className="font-medium text-foreground">{so.carrier || '—'}</span> ·{' '}
                        {t('orders.detail.trackingCode')}:{' '}
                        <span className="font-mono font-medium text-foreground">{so.trackingCode}</span>
                      </p>
                    )}

                    {(so.items ?? []).length > 0 ? (
                      <ul className="divide-y divide-border rounded-md border border-border bg-muted/20">
                        {(so.items ?? []).map((item) => (
                          <li key={item.orderItemId} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                            <div className="min-w-0">
                              <p className="truncate font-medium text-foreground">{item.productName}</p>
                              <p className="text-muted-foreground">
                                {item.variantLabel} × {item.quantity}
                              </p>
                            </div>
                            <span className="shrink-0 font-medium tabular-nums">{formatVnd(item.lineTotal)}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs text-muted-foreground">{t('orders.detail.noItems')}</p>
                    )}
                  </article>
                ))}
              </section>

              <section className="space-y-2">
                <h3 className="flex items-center gap-1.5 font-semibold text-foreground">
                  <CreditCard aria-hidden="true" className="size-4 text-primary" />
                  {t('orders.detail.transactionsSection', { count: detail.transactions?.length ?? 0 })}
                </h3>
                {(detail.transactions ?? []).length === 0 ? (
                  <p className="text-xs text-muted-foreground">{t('orders.detail.noTransactions')}</p>
                ) : (
                  <div className="space-y-2">
                    {(detail.transactions ?? []).map((tx) => (
                      <div
                        key={tx.paymentId}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3 text-xs"
                      >
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-medium text-foreground">{tx.gatewayRef || '—'}</span>
                            <StatusBadge status={tx.status} />
                          </div>
                          <CopyableId value={tx.paymentId} display={tx.paymentId.slice(0, 8) + '…'} label="Payment ID" />
                        </div>
                        <div className="text-right tabular-nums">
                          <p className="font-semibold text-foreground">{formatVnd(tx.amount)}</p>
                          <p className="text-muted-foreground">{formatDateTime(tx.completedAt ?? tx.createdAt)}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="space-y-2">
                <h3 className="flex items-center gap-1.5 font-semibold text-foreground">
                  <Truck aria-hidden="true" className="size-4 text-primary" />
                  {t('orders.detail.shipmentsSection', { count: detail.shipments?.length ?? 0 })}
                </h3>
                {(detail.shipments ?? []).length === 0 ? (
                  <p className="text-xs text-muted-foreground">{t('orders.detail.noShipments')}</p>
                ) : (
                  <div className="space-y-2">
                    {(detail.shipments ?? []).map((sh) => (
                      <div
                        key={sh.shipmentId}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3 text-xs"
                      >
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-medium text-foreground">{sh.trackingCode || '—'}</span>
                            <StatusBadge status={sh.status} />
                          </div>
                          <p className="text-muted-foreground">
                            {sh.carrier} · {sh.kind}
                          </p>
                        </div>
                        <span className="text-muted-foreground tabular-nums">{formatDateTime(sh.createdAt)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="space-y-2">
                <h3 className="flex items-center gap-1.5 font-semibold text-foreground">
                  <Clock aria-hidden="true" className="size-4 text-primary" />
                  {t('orders.detail.historySection', { count: detail.history?.length ?? 0 })}
                </h3>
                {(detail.history ?? []).length === 0 ? (
                  <p className="text-xs text-muted-foreground">{t('orders.detail.noHistory')}</p>
                ) : (
                  <ol className="space-y-2 border-l border-border pl-3.5 text-xs">
                    {(detail.history ?? []).map((entry) => (
                      <li key={entry.historyId} className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge status={entry.toStatus} />
                          <span className="font-medium text-foreground">{entry.cause}</span>
                          <span className="text-muted-foreground tabular-nums">{formatDateTime(entry.at)}</span>
                        </div>
                        <p className="text-muted-foreground">
                          {entry.actor || 'Người dùng đã xóa'}
                          {entry.note ? ` · ${entry.note}` : ''}
                        </p>
                      </li>
                    ))}
                  </ol>
                )}
              </section>
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}
