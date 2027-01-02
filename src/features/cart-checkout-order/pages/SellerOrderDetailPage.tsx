import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  MapPin,
  RefreshCw,
  ShieldAlert,
  Store,
  XCircle,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { ApiError } from '@/api/errors'
import {
  AuditReasonDialog,
  CopyableId,
  ServiceFallbackBanner,
  ShopPackageCard,
  ShopPackageItem,
  SlaCountdownPill,
} from '@/components/shared'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { DisclosurePanel } from '@/components/ui/disclosure-panel'
import { Skeleton } from '@/components/ui/skeleton'
import { StatusBadge } from '@/components/ui/status-badge'
import { getShipmentTimeline, httpUrl } from '@/features/payment-shipping/api'
import { useAuthSession } from '@/lib/auth/session'
import { formatDateTime, formatVnd } from '@/lib/format'
import { OrderPackageItems } from '../components/OrderPackageItems'
import { PickupAddressAlert } from '../components/PickupAddressAlert'
import { SellerOrderHistoryTimeline } from '../components/SellerOrderHistoryTimeline'
import { SellerShipmentSection } from '../components/SellerShipmentSection'
import { ShippingLabelDialog } from '../components/ShippingLabelDialog'
import { fallbackShopName } from '../api'
import {
  apiCancelSellerOrder,
  apiConfirmSellerOrder,
  apiGetSellerOrderDetail,
  apiGetSellerShop,
  apiGetShipmentLabel,
  apiListShipmentsBySellerOrder,
  apiRejectSellerOrder,
  apiRetryShipment,
  canSellerCancelBeforePickup,
  hasValidPickupAddress,
  isPickupAddressMissingError,
  isShipmentPickedUp,
  pickActiveForwardShipment,
  resolveConfirmStartedAt,
  type SellerShipmentView,
  type ShipmentLabelResult,
} from '../seller-orders-api'

export type SellerOrderDetailPageProps = {
  /** Override mở URL nhãn vận chuyển phục vụ unit/integration test. */
  onOpenLabel?: (url: string) => void
}

/** Thông báo sau một thao tác: `confirm` thì câu chữ đổi theo tiến độ tạo vận đơn, còn lại là câu cố định. */
type ActionSuccess = { kind: 'confirm' } | { message: string }

function SellerOrderDetailSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
      <div className="space-y-4 lg:col-span-8">
        <Skeleton className="h-56 w-full rounded-lg" />
        <Skeleton className="h-44 w-full rounded-lg" />
        <Skeleton className="h-40 w-full rounded-lg" />
      </div>
      <div className="space-y-4 lg:col-span-4">
        <Skeleton className="h-48 w-full rounded-lg" />
        <Skeleton className="h-36 w-full rounded-lg" />
      </div>
    </div>
  )
}

const MAX_SHIPMENT_POLLS = 6
const SHIPMENT_POLL_INTERVAL_MS = 2500

function isPendingWaybill(
  list: SellerShipmentView[] | undefined,
  status: string | undefined,
  orderTrackingCode: string | null | undefined,
): boolean {
  const active = pickActiveForwardShipment(list ?? [])
  const hasTracking = Boolean(active?.trackingCode || orderTrackingCode)
  if (hasTracking || active?.status === 'CREATE_FAILED') return false
  return active?.status === 'PENDING_CREATION' || (status === 'CONFIRMED' && (list?.length ?? 0) === 0)
}

export function SellerOrderDetailPage({ onOpenLabel }: SellerOrderDetailPageProps) {
  const { t } = useTranslation('sellerOrders')
  const { id: sellerOrderId = '' } = useParams()
  const session = useAuthSession()
  const queryClient = useQueryClient()

  const [pickup422Error, setPickup422Error] = useState<ApiError | null>(null)
  const [actionError, setActionError] = useState<ApiError | Error | null>(null)
  const [actionSuccess, setActionSuccess] = useState<ActionSuccess | null>(null)
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false)
  const [reasonDialogMode, setReasonDialogMode] = useState<'reject' | 'cancel' | null>(null)
  const [labelPreview, setLabelPreview] = useState<ShipmentLabelResult | null>(null)
  const [pollBaseline, setPollBaseline] = useState<{ orderId: string; count: number }>({
    orderId: sellerOrderId,
    count: 0,
  })
  const baselineCount = pollBaseline.orderId === sellerOrderId ? pollBaseline.count : 0

  const shopQuery = useQuery({
    queryKey: ['seller', 'shop'],
    queryFn: apiGetSellerShop,
    enabled: Boolean(session.accessToken),
    retry: false,
    staleTime: 5 * 60_000,
  })

  const myShop = shopQuery.data

  const detailQuery = useQuery({
    queryKey: ['seller-orders', 'detail', sellerOrderId],
    queryFn: () => apiGetSellerOrderDetail(sellerOrderId),
    enabled: Boolean(session.accessToken) && Boolean(sellerOrderId),
    retry: false,
  })

  const detail = detailQuery.data

  const isForbiddenShop =
    (detailQuery.error instanceof ApiError && detailQuery.error.status === 403) ||
    Boolean(detail && myShop?.shopId && detail.shopId !== myShop.shopId)

  const isNotFound = detailQuery.error instanceof ApiError && detailQuery.error.status === 404

  const shipmentsQuery = useQuery({
    queryKey: ['seller-orders', 'shipments', sellerOrderId],
    queryFn: () => apiListShipmentsBySellerOrder(sellerOrderId),
    enabled:
      Boolean(session.accessToken) &&
      Boolean(detail) &&
      !isForbiddenShop &&
      detail?.status !== 'PENDING_PAYMENT' &&
      detail?.status !== 'AWAITING_CONFIRMATION',
    retry: false,
    refetchInterval: ({ state }) => {
      if (state.status !== 'success') return false
      if (!isPendingWaybill(state.data, detail?.status, detail?.trackingCode)) return false
      const pollsDone = Math.max(0, state.dataUpdateCount - baselineCount)
      if (pollsDone >= MAX_SHIPMENT_POLLS) return false
      return SHIPMENT_POLL_INTERVAL_MS
    },
  })

  const shipmentsData = shipmentsQuery.data
  const shipment = useMemo(
    () => pickActiveForwardShipment(shipmentsData ?? []),
    [shipmentsData],
  )

  const resolvedTrackingCode = shipment?.trackingCode || detail?.trackingCode || ''
  // Đọc isFetching vô điều kiện để component luôn render lại khi poll nền kết thúc (kể cả khi dữ liệu giữ nguyên []).
  const shipmentsFetching = shipmentsQuery.isFetching
  const getShipmentsUpdateCount = () =>
    queryClient.getQueryState(['seller-orders', 'shipments', sellerOrderId])?.dataUpdateCount ?? 0
  const awaitingWaybill =
    shipmentsQuery.isSuccess && isPendingWaybill(shipmentsData, detail?.status, detail?.trackingCode)
  const pollsDone = Math.max(0, getShipmentsUpdateCount() - baselineCount)
  const showPollExhausted = awaitingWaybill && pollsDone >= MAX_SHIPMENT_POLLS

  const trackingQuery = useQuery({
    queryKey: ['shipments', 'tracking', shipment?.shipmentId],
    queryFn: () => getShipmentTimeline(shipment!.shipmentId),
    enabled:
      Boolean(session.accessToken) &&
      Boolean(shipment?.shipmentId) &&
      shipment?.status !== 'PENDING_CREATION' &&
      shipment?.status !== 'CREATE_FAILED',
    retry: false,
  })

  function invalidateOrderAndShipments() {
    void queryClient.invalidateQueries({ queryKey: ['seller-orders'] })
    void queryClient.invalidateQueries({ queryKey: ['shipments', 'tracking'] })
  }

  const confirmMutation = useMutation({
    mutationFn: () => apiConfirmSellerOrder(sellerOrderId),
    onMutate: () => {
      setPickup422Error(null)
      setActionError(null)
      setActionSuccess(null)
    },
    onSuccess: () => {
      setConfirmDialogOpen(false)
      setPollBaseline({ orderId: sellerOrderId, count: getShipmentsUpdateCount() })
      setActionSuccess({ kind: 'confirm' })
      invalidateOrderAndShipments()
    },
    onError: (err) => {
      setConfirmDialogOpen(false)
      if (err instanceof ApiError && err.status === 409) {
        invalidateOrderAndShipments()
      }
      if (isPickupAddressMissingError(err, 'shipment_action')) {
        setPickup422Error(err)
        return
      }
      setActionError(err instanceof Error ? err : new Error(t('detail.feedback.actionErrorFallback')))
    },
  })

  const rejectMutation = useMutation({
    mutationFn: (reason: string) => apiRejectSellerOrder(sellerOrderId, reason),
    onMutate: () => {
      setPickup422Error(null)
      setActionError(null)
      setActionSuccess(null)
    },
    onSuccess: () => {
      setActionSuccess({ message: t('detail.feedback.rejectSuccess') })
      invalidateOrderAndShipments()
    },
  })

  const cancelMutation = useMutation({
    mutationFn: (reason: string) => apiCancelSellerOrder(sellerOrderId, reason),
    onMutate: () => {
      setPickup422Error(null)
      setActionError(null)
      setActionSuccess(null)
    },
    onSuccess: () => {
      setActionSuccess({ message: t('detail.feedback.cancelSuccess') })
      invalidateOrderAndShipments()
    },
    onError: (err) => {
      if (err instanceof ApiError && err.status === 409) {
        invalidateOrderAndShipments()
      }
    },
  })

  const printLabelMutation = useMutation({
    mutationFn: async (target: SellerShipmentView) => {
      const label = await apiGetShipmentLabel(target.shipmentId)
      const labelUrl = httpUrl(label.labelUrl)
      if (!labelUrl) throw new Error(t('shipment.labelDialog.noUrlHint'))
      return { ...label, labelUrl }
    },
    onMutate: () => {
      setActionError(null)
    },
    onSuccess: (result) => {
      setLabelPreview(result)
      if (result.labelUrl && onOpenLabel) {
        onOpenLabel(result.labelUrl)
      }
    },
    onError: (err) => {
      setActionError(err instanceof Error ? err : new Error(t('detail.feedback.actionErrorFallback')))
    },
  })

  const retryShipmentMutation = useMutation({
    mutationFn: (target: SellerShipmentView) => apiRetryShipment(target.shipmentId),
    onMutate: () => {
      setPickup422Error(null)
      setActionError(null)
      setActionSuccess(null)
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<SellerShipmentView[]>(['seller-orders', 'shipments', sellerOrderId], (shipments) =>
        shipments?.map((item) => item.shipmentId === updated.shipmentId ? updated : item),
      )
      setPollBaseline({ orderId: sellerOrderId, count: getShipmentsUpdateCount() })
      setActionSuccess({ message: t('detail.feedback.retryShipmentSuccess') })
      invalidateOrderAndShipments()
    },
    onError: (err) => {
      if (isPickupAddressMissingError(err, 'shipment_action')) {
        setPickup422Error(err)
        return
      }
      setActionError(err instanceof Error ? err : new Error(t('detail.feedback.actionErrorFallback')))
    },
  })

  const isAwaitingConfirm = detail?.status === 'AWAITING_CONFIRMATION'
  const isConfirmed = detail?.status === 'CONFIRMED'
  const canConfirm =
    isAwaitingConfirm && (detail?.availableActions == null || detail.availableActions.includes('CONFIRM'))
  const canReject =
    isAwaitingConfirm && (detail?.availableActions == null || detail.availableActions.includes('REJECT'))
  const canCancelBeforePickup =
    detail != null &&
    canSellerCancelBeforePickup(detail.status, detail.availableActions, shipment?.status)
  const pickedUpLock = isConfirmed && isShipmentPickedUp(shipment?.status)

  const shopDisplayName =
    myShop?.name || (detail ? fallbackShopName(detail.shopId) : '')


  const isMutating =
    confirmMutation.isPending ||
    rejectMutation.isPending ||
    cancelMutation.isPending ||
    retryShipmentMutation.isPending

  const effectiveSuccess = showPollExhausted
    ? null
    : !actionSuccess
      ? null
      : 'kind' in actionSuccess
        ? resolvedTrackingCode
          ? t('detail.feedback.confirmSuccessShipmentReady')
          : t('detail.feedback.confirmSuccess')
        : actionSuccess.message

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <Link
            to="/seller/orders"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
          >
            <ArrowLeft aria-hidden="true" className="size-3.5" />
            <span>{t('detail.backToList')}</span>
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight">
              {detail && !isForbiddenShop
                ? t('detail.title', { code: detail.sellerOrderCode })
                : t('detail.loadingTitle')}
            </h1>
            {detail && !isForbiddenShop && <StatusBadge status={detail.status} />}
          </div>
          {detail && !isForbiddenShop && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <span className="flex items-center gap-1">
                <span>{t('detail.parentOrderLabel')}:</span>
                <CopyableId
                  value={detail.orderId}
                  display={detail.orderCode}
                  label={t('common.orderCodeLabel')}
                />
              </span>
              <span className="tabular-nums">
                {t('detail.createdAtLabel', { datetime: formatDateTime(detail.createdAt) })}
              </span>
              {detail.deliveredAt && (
                <span className="tabular-nums">
                  {t('detail.deliveredAtLabel', { datetime: formatDateTime(detail.deliveredAt) })}
                </span>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {detail && !isForbiddenShop && isAwaitingConfirm && detail.confirmDueAt && (
            <SlaCountdownPill
              label={t('common.confirmSlaLabel')}
              startedAt={resolveConfirmStartedAt(detail.createdAt, detail.updatedAt, detail.confirmDueAt)}
              deadline={detail.confirmDueAt}
            />
          )}
          {detail && !isForbiddenShop && detail.status === 'DELIVERED' && detail.completeDueAt && (
            <SlaCountdownPill
              label={t('common.completeSlaLabel')}
              startedAt={detail.deliveredAt ?? detail.updatedAt}
              deadline={detail.completeDueAt}
            />
          )}
          {!isForbiddenShop && !isNotFound && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={detailQuery.isFetching}
              onClick={() => void detailQuery.refetch()}
            >
              <RefreshCw aria-hidden="true" className={detailQuery.isFetching ? 'animate-spin' : undefined} />
              {detailQuery.isFetching ? t('common.refreshing') : t('common.refresh')}
            </Button>
          )}
        </div>
      </div>

      {isForbiddenShop ? (
        <section
          role="alert"
          className="flex flex-col items-center gap-3 rounded-lg border border-status-danger-border bg-status-danger p-8 text-center text-status-danger-foreground"
        >
          <ShieldAlert aria-hidden="true" className="size-10" />
          <h2 className="text-lg font-semibold">{t('common.forbiddenTitle')}</h2>
          <p className="max-w-md text-sm">{t('common.forbiddenDescription')}</p>
          <Button asChild variant="outline" size="sm" className="mt-1">
            <Link to="/seller/orders">{t('common.backToList')}</Link>
          </Button>
        </section>
      ) : detailQuery.isLoading ? (
        <SellerOrderDetailSkeleton />
      ) : isNotFound ? (
        <section className="flex flex-col items-center gap-3 rounded-lg border border-border bg-card p-8 text-center shadow-xs">
          <h2 className="text-lg font-semibold">{t('detail.notFoundTitle')}</h2>
          <p className="max-w-md text-sm text-muted-foreground">{t('detail.notFoundDescription')}</p>
          <Button asChild variant="outline" size="sm" className="mt-1">
            <Link to="/seller/orders">{t('common.backToList')}</Link>
          </Button>
        </section>
      ) : detailQuery.isError || !detail ? (
        <ServiceFallbackBanner
          message={detailQuery.error instanceof ApiError ? detailQuery.error.message : t('detail.loadError')}
          onRetry={() => void detailQuery.refetch()}
          isRetrying={detailQuery.isFetching}
        />
      ) : (
        <>
          <PickupAddressAlert
            apiError={pickup422Error}
            proactiveMissing={Boolean(myShop && !hasValidPickupAddress(myShop.pickupAddress))}
            onDismissError={() => setPickup422Error(null)}
          />

          {effectiveSuccess && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-lg border border-status-success-border bg-status-success p-4 text-sm text-status-success-foreground"
            >
              <CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              <p className="font-medium">{effectiveSuccess}</p>
            </div>
          )}

          {showPollExhausted && (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-status-warning-border bg-status-warning p-4 text-sm text-status-warning-foreground"
            >
              <p className="flex items-start gap-2 font-medium">
                <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                <span>{t('detail.feedback.waybillPollExhausted')}</span>
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={shipmentsFetching}
                onClick={() => {
                  setPollBaseline({ orderId: sellerOrderId, count: getShipmentsUpdateCount() })
                  void shipmentsQuery.refetch()
                }}
              >
                <RefreshCw aria-hidden="true" className={shipmentsFetching ? 'animate-spin' : undefined} />
                {t('shipment.refresh')}
              </Button>
            </div>
          )}

          {actionError && (
            <div
              role="alert"
              className="space-y-1.5 rounded-lg border border-status-danger-border bg-status-danger p-4 text-sm text-status-danger-foreground"
            >
              <p className="flex items-start gap-2 font-medium">
                <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                <span>{actionError.message}</span>
              </p>
              {actionError instanceof ApiError && actionError.correlationId && (
                <p className="flex items-center gap-1 text-xs">
                  <span>{t('common.correlationId')}:</span>
                  <CopyableId value={actionError.correlationId} label={t('common.correlationId')} />
                </p>
              )}
            </div>
          )}

          {detail.hasOpenComplaint && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-lg border border-status-warning-border bg-status-warning p-4 text-sm text-status-warning-foreground"
            >
              <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              <p>{t('detail.openComplaintAlert')}</p>
            </div>
          )}

          {detail.cancelCause && (
            <div
              role="status"
              className="space-y-1 rounded-lg border border-status-danger-border bg-status-danger p-4 text-sm text-status-danger-foreground"
            >
              <p className="font-semibold">
                {t('detail.cancelNotice.title', {
                  cause: t(`detail.cancelNotice.causes.${detail.cancelCause}` as never, {
                    defaultValue: detail.cancelCause,
                  }),
                })}
              </p>
              {detail.cancelReason && (
                <p className="text-xs">
                  {t('detail.cancelNotice.reasonLabel', { reason: detail.cancelReason })}
                </p>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12 lg:gap-6">
            <aside className="min-w-0 space-y-3 lg:col-span-4 lg:col-start-9 lg:row-start-1">
              {(isAwaitingConfirm || isConfirmed) && (
                <section
                  aria-labelledby="seller-actions-heading"
                  className="space-y-4 rounded-lg border border-border bg-card p-4 shadow-xs sm:p-5"
                >
                  <div className="border-b border-border pb-3">
                    <h2 id="seller-actions-heading" className="flex items-center gap-2 text-base font-semibold">
                      <Store aria-hidden="true" className="size-4 text-primary" />
                      <span>{t('detail.actions.sectionTitle')}</span>
                    </h2>
                  </div>

                  {isAwaitingConfirm ? (
                    <div className="space-y-3">
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        {t('detail.actions.confirmHint')}
                      </p>
                      <div className="flex flex-col gap-2">
                        {canConfirm && (
                          <Button
                            type="button"
                            disabled={isMutating}
                            onClick={() => setConfirmDialogOpen(true)}
                            className="w-full"
                          >
                            {confirmMutation.isPending && (
                              <Loader2 aria-hidden="true" className="animate-spin" />
                            )}
                            {confirmMutation.isPending
                              ? t('detail.actions.confirmingButton')
                              : t('detail.actions.confirmButton')}
                          </Button>
                        )}
                        {canReject && (
                          <Button
                            type="button"
                            variant="destructive-outline"
                            disabled={isMutating}
                            onClick={() => setReasonDialogMode('reject')}
                            className="w-full"
                          >
                            <XCircle aria-hidden="true" />
                            {t('detail.actions.rejectButton')}
                          </Button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        {t('detail.actions.confirmedHint')}
                      </p>
                      <div className="flex flex-col gap-2">
                        <Button
                          type="button"
                          variant="destructive-outline"
                          disabled={!canCancelBeforePickup || isMutating}
                          onClick={() => setReasonDialogMode('cancel')}
                          className="w-full"
                        >
                          <XCircle aria-hidden="true" />
                          {t('detail.actions.cancelBeforePickupButton')}
                        </Button>

                        {pickedUpLock && (
                          <p className="rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
                            {t('detail.actions.cancelLockedByPickup')}
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </section>
              )}

              <DisclosurePanel
                title={t('detail.deliveryAddress.title')}
                summary={detail.deliveryAddress?.contactName || 'Người dùng đã xóa'}
                icon={<MapPin />}
              >
                <dl className="space-y-2 text-sm">
                  <div>
                    <dt className="text-xs text-muted-foreground">{t('detail.deliveryAddress.recipient')}</dt>
                    <dd className="font-medium text-foreground">
                      {detail.deliveryAddress?.contactName || 'Người dùng đã xóa'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">{t('detail.deliveryAddress.phone')}</dt>
                    <dd className="font-mono text-xs text-foreground">
                      {detail.deliveryAddress?.phone || '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">{t('detail.deliveryAddress.address')}</dt>
                    <dd className="text-xs leading-relaxed text-muted-foreground">
                      {[
                        detail.deliveryAddress?.line,
                        detail.deliveryAddress?.ward,
                        detail.deliveryAddress?.district,
                        detail.deliveryAddress?.province,
                      ]
                        .filter(Boolean)
                        .join(', ')}
                    </dd>
                  </div>
                </dl>
              </DisclosurePanel>

              <DisclosurePanel title={t('detail.summary.title')} summary={formatVnd(detail.totalAmount)}>
                <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 text-sm tabular-nums">
                  <dt className="text-muted-foreground">{t('detail.summary.itemsAmount')}</dt>
                  <dd className="text-right font-medium">{formatVnd(detail.itemsAmount)}</dd>
                  <dt className="text-muted-foreground">{t('detail.summary.shippingFee')}</dt>
                  <dd className="text-right font-medium">{formatVnd(detail.shippingFee)}</dd>
                  {detail.discountAmount > 0 && (
                    <>
                      <dt className="text-muted-foreground">{t('detail.summary.discountAmount')}</dt>
                      <dd className="text-right font-medium">- {formatVnd(detail.discountAmount)}</dd>
                    </>
                  )}
                  <dt className="border-t border-border pt-2 font-semibold">{t('detail.summary.totalAmount')}</dt>
                  <dd className="border-t border-border pt-2 text-right font-bold text-foreground">
                    {formatVnd(detail.totalAmount)}
                  </dd>
                  <dt className="text-xs text-muted-foreground">{t('detail.summary.refundStatus')}</dt>
                  <dd className="text-right text-xs font-medium">
                    {t(`detail.summary.refundValues.${detail.refundStatus}` as never, {
                      defaultValue: detail.refundStatus,
                    })}
                  </dd>
                </dl>
              </DisclosurePanel>
            </aside>

            <div className="min-w-0 space-y-4 lg:col-span-8 lg:col-start-1 lg:row-start-1">
              <ShopPackageCard
                shop={{ id: detail.shopId, name: shopDisplayName }}
                shopHref={null}
                code={{ value: detail.sellerOrderId, display: detail.sellerOrderCode }}
              >
                <OrderPackageItems items={(detail.items ?? []).map((item) => (
                  <ShopPackageItem
                    key={item.orderItemId}
                    name={item.productName}
                    variantLabel={item.variantLabel}
                    imageRef={item.imageRef}
                    quantity={item.quantity}
                    unitPrice={item.unitPrice}
                    end={
                      <span className="text-sm font-semibold text-foreground tabular-nums">
                        {formatVnd(item.lineTotal)}
                      </span>
                    }
                  />
                ))} />
              </ShopPackageCard>

              <SellerShipmentSection
                orderStatus={detail.status}
                orderCarrier={detail.carrier}
                orderTrackingCode={detail.trackingCode}
                shipment={shipment}
                isLoading={shipmentsQuery.isLoading}
                error={shipmentsQuery.error}
                isFetching={shipmentsQuery.isFetching}
                onRefreshShipment={() => void shipmentsQuery.refetch()}
                onPrintLabel={(target) => printLabelMutation.mutate(target)}
                isPrintingLabel={printLabelMutation.isPending}
                onRetryShipment={(target) => retryShipmentMutation.mutate(target)}
                isRetryingShipment={retryShipmentMutation.isPending}
                trackingEvents={trackingQuery.data?.events}
                deliveryAttempts={trackingQuery.data?.deliveryAttempts}
                deliveryAttemptLimit={trackingQuery.data?.deliveryAttemptLimit}
                isTrackingLoading={trackingQuery.isLoading}
                trackingError={trackingQuery.error}
                onRetryTracking={() => void trackingQuery.refetch()}
              />

              <SellerOrderHistoryTimeline history={detail.history ?? []} />
            </div>
          </div>

          <Dialog open={confirmDialogOpen} onOpenChange={(next) => { if (!confirmMutation.isPending) setConfirmDialogOpen(next) }}>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>
                  {t('detail.confirmDialog.title', { code: detail.sellerOrderCode })}
                </DialogTitle>
                <DialogDescription>
                  {t('detail.confirmDialog.description')}
                </DialogDescription>
              </DialogHeader>
              <dl className="space-y-2 rounded-md border border-border bg-background/70 p-3 text-sm tabular-nums">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-muted-foreground">{t('detail.confirmDialog.packageCode')}</dt>
                  <dd className="font-mono font-medium">{detail.sellerOrderCode}</dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-muted-foreground">{t('detail.confirmDialog.itemCount')}</dt>
                  <dd className="font-medium">
                    {(detail.items ?? []).reduce((sum, item) => sum + item.quantity, 0)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-border pt-2">
                  <dt className="font-medium">{t('detail.confirmDialog.totalAmount')}</dt>
                  <dd className="font-bold text-price">{formatVnd(detail.totalAmount)}</dd>
                </div>
              </dl>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={confirmMutation.isPending}
                  onClick={() => setConfirmDialogOpen(false)}
                >
                  {t('detail.confirmDialog.cancel')}
                </Button>
                <Button
                  type="button"
                  disabled={confirmMutation.isPending}
                  onClick={() => confirmMutation.mutate()}
                >
                  {confirmMutation.isPending && <Loader2 aria-hidden="true" className="animate-spin" />}
                  {confirmMutation.isPending
                    ? t('detail.actions.confirmingButton')
                    : t('detail.confirmDialog.confirm')}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <AuditReasonDialog
            open={reasonDialogMode !== null}
            onOpenChange={(next) => {
              if (!next) setReasonDialogMode(null)
            }}
            title={
              reasonDialogMode === 'reject'
                ? t('detail.rejectDialog.title', { code: detail.sellerOrderCode })
                : t('detail.cancelDialog.title', { code: detail.sellerOrderCode })
            }
            description={
              reasonDialogMode === 'reject'
                ? t('detail.rejectDialog.description')
                : t('detail.cancelDialog.description')
            }
            confirmLabel={
              reasonDialogMode === 'reject'
                ? t('detail.rejectDialog.confirm')
                : t('detail.cancelDialog.confirm')
            }
            variant="destructive"
            minLength={1}
            onConfirm={async (reason) => {
              if (reasonDialogMode === 'reject') {
                await rejectMutation.mutateAsync(reason)
                return
              }
              await cancelMutation.mutateAsync(reason)
            }}
          />

          <ShippingLabelDialog
            open={labelPreview !== null}
            onOpenChange={(next) => {
              if (!next) setLabelPreview(null)
            }}
            label={labelPreview}
            sellerOrderCode={detail.sellerOrderCode}
            carrier={shipment?.carrier || detail.carrier}
            trackingCode={shipment?.trackingCode || detail.trackingCode}
            deliveryAddress={detail.deliveryAddress}
            onOpenExternal={onOpenLabel}
          />
        </>
      )}
    </div>
  )
}
