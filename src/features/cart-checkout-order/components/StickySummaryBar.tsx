import { Loader2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { formatVnd } from '@/lib/format'
import { cn } from '@/lib/utils'

export type SummaryRow = {
  label: string
  value: string
  muted?: boolean
}

export type DesktopOrderSummaryProps = {
  title: string
  rows: SummaryRow[]
  totalLabel: string
  /** `null` = chưa tính được (VD chưa chọn địa chỉ) → hiện "—". */
  totalAmount: number | null
  ctaLabel: string
  onAction: () => void
  disabled?: boolean
  isPending?: boolean
  pendingLabel?: string
  /** Số tiền chưa tính xong → khung xương thay vì con số 0 gây hiểu nhầm. */
  isLoading?: boolean
  loadingLabel?: string
  notice?: ReactNode
  statusNotice?: ReactNode
  footerNote?: ReactNode
  className?: string
}

/**
 * Khối tổng kết đơn hàng sticky bên phải trên Desktop (`lg:col-span-4`, 04-UI-UX-Design-Brief §5.1).
 */
export function DesktopOrderSummary({
  title,
  rows,
  totalLabel,
  totalAmount,
  ctaLabel,
  onAction,
  disabled = false,
  isPending = false,
  pendingLabel,
  isLoading = false,
  loadingLabel,
  notice,
  statusNotice,
  footerNote,
  className,
}: DesktopOrderSummaryProps) {
  return (
    <aside
      aria-label={title}
      aria-busy={isLoading || undefined}
      className={cn('soa-surface p-5 sm:p-6 lg:sticky lg:top-20', className)}
    >
      <h2 className="border-b border-border pb-3 text-base font-semibold tracking-[-0.01em] text-foreground sm:text-lg">
        {title}
      </h2>
      {isLoading && (
        <p className="sr-only" role="status">
          {loadingLabel}
        </p>
      )}

      <dl className="mt-4 space-y-2.5 text-sm tabular-nums">
        {rows.map((row) => (
          <div key={row.label} className="flex items-start justify-between gap-3">
            <dt className="text-muted-foreground">{row.label}</dt>
            <dd className={cn('text-right font-medium text-foreground', row.muted && 'text-muted-foreground')}>
              {isLoading ? <Skeleton className="ml-auto h-4 w-20" aria-hidden="true" /> : row.value}
            </dd>
          </div>
        ))}
      </dl>

      <Separator className="my-4" />

      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm font-semibold text-foreground">{totalLabel}</span>
        {isLoading ? (
          <Skeleton className="h-7 w-28" aria-hidden="true" />
        ) : totalAmount === null ? (
          <span className="text-xl font-bold text-muted-foreground sm:text-2xl">—</span>
        ) : (
          <span className="text-xl font-bold text-price tabular-nums sm:text-2xl">{formatVnd(totalAmount)}</span>
        )}
      </div>

      {notice && <div className="mt-4">{notice}</div>}
      {statusNotice && <div className="mt-3">{statusNotice}</div>}

      <Button
        type="button"
        variant="cta"
        size="cta"
        disabled={disabled || isPending}
        onClick={onAction}
        className="mt-5 w-full"
      >
        {isPending && <Loader2 aria-hidden="true" className="animate-spin" />}
        {isPending && pendingLabel ? pendingLabel : ctaLabel}
      </Button>

      {footerNote && <div className="mt-3 text-xs text-muted-foreground">{footerNote}</div>}
    </aside>
  )
}

export type MobileStickyBottomBarProps = {
  totalLabel: string
  /** `null` = chưa tính được (VD chưa chọn địa chỉ) → hiện "—". */
  totalAmount: number | null
  breakdown?: {
    itemsLabel: string
    itemsTotal: number
    shippingLabel: string
    shippingTotal: number
  }
  statusNotice?: ReactNode
  ctaLabel: string
  onAction: () => void
  disabled?: boolean
  isPending?: boolean
  pendingLabel?: string
  /** Số tiền chưa tính xong → khung xương thay vì con số 0 gây hiểu nhầm. */
  isLoading?: boolean
  loadingLabel?: string
  /** Tiện ích bên trái trên mobile (VD: checkbox "Tất cả" ở Giỏ hàng). */
  leading?: ReactNode
  className?: string
}

/**
 * Sticky Bottom Checkout Bar cho thiết bị di động từ 360px trở lên (04-UI-UX-Design-Brief §5.1, NFR-CMP-002).
 * Tap target nút chính ≥ 44px (`h-11`), bố cục gọn tránh tràn ngang ở chiều rộng 360px.
 */
export function MobileStickyBottomBar({
  totalLabel,
  totalAmount,
  breakdown,
  statusNotice,
  ctaLabel,
  onAction,
  disabled = false,
  isPending = false,
  pendingLabel,
  isLoading = false,
  loadingLabel,
  leading,
  className,
}: MobileStickyBottomBarProps) {
  return (
    <div
      data-testid="mobile-sticky-bar"
      aria-busy={isLoading || undefined}
      className={cn(
        'fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card px-3 py-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))] shadow-[0_-6px_24px_rgba(15,23,42,0.08)] lg:hidden',
        className,
      )}
    >
      <div className="mx-auto max-w-7xl space-y-1.5">
        {breakdown && (
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground tabular-nums">
            <span>
              {breakdown.itemsLabel}:{' '}
              <strong className="font-medium text-foreground">{formatVnd(breakdown.itemsTotal)}</strong>
            </span>
            <span>
              {breakdown.shippingLabel}:{' '}
              <strong className="font-medium text-foreground">{formatVnd(breakdown.shippingTotal)}</strong>
            </span>
          </div>
        )}
        {statusNotice}
        <div className="flex items-center justify-between gap-2.5">
          {leading && <div className="shrink-0">{leading}</div>}

          <div className="min-w-0 flex-1 text-right">
            <p className="truncate text-xs text-muted-foreground">{totalLabel}</p>
            {isLoading ? (
              <>
                <p className="sr-only" role="status">
                  {loadingLabel}
                </p>
                <Skeleton className="ml-auto h-5 w-24" aria-hidden="true" />
              </>
            ) : totalAmount === null ? (
              <p className="truncate text-base font-bold text-muted-foreground">—</p>
            ) : (
              <p className="truncate text-base font-bold text-price tabular-nums">{formatVnd(totalAmount)}</p>
            )}
          </div>

          <Button
            type="button"
            variant="cta"
            disabled={disabled || isPending}
            onClick={onAction}
            className="h-11 shrink-0 px-3.5 text-sm font-semibold"
          >
            {isPending && <Loader2 aria-hidden="true" className="animate-spin" />}
            {isPending && pendingLabel ? pendingLabel : ctaLabel}
          </Button>
        </div>
      </div>
    </div>
  )
}
