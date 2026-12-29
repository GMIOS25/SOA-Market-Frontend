import { X } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { cn } from '@/lib/utils'

export type ToastProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: ReactNode
  description?: ReactNode
  action?: ReactNode
  icon?: ReactNode
  variant?: 'default' | 'success' | 'danger'
  /** Thời gian tự đóng (ms). Truyền `0` hoặc số âm để không tự đóng. */
  duration?: number
  dismissLabel?: string
  className?: string
}

const variantClasses: Record<NonNullable<ToastProps['variant']>, string> = {
  default: 'border-border bg-card text-card-foreground',
  success: 'border-status-success-border bg-status-success text-status-success-foreground',
  danger: 'border-status-danger-border bg-status-danger text-status-danger-foreground',
}

/** Thông báo nổi góc trên phải (portal ra `document.body`), hỗ trợ `aria-live`, hành động nhanh và tự ẩn. */
export function Toast({
  open,
  onOpenChange,
  title,
  description,
  action,
  icon,
  variant = 'default',
  duration = 4000,
  dismissLabel = 'Đóng thông báo',
  className,
}: ToastProps) {
  useEffect(() => {
    if (!open || duration <= 0) return
    const timer = window.setTimeout(() => onOpenChange(false), duration)
    return () => window.clearTimeout(timer)
  }, [open, duration, onOpenChange])

  if (!open || typeof document === 'undefined') return null

  return createPortal(
    <div
      role={variant === 'danger' ? 'alert' : 'status'}
      aria-live={variant === 'danger' ? 'assertive' : 'polite'}
      aria-atomic="true"
      className={cn(
        'fixed top-4 right-4 z-[60] flex w-[min(calc(100vw-2rem),26rem)] items-start gap-3 rounded-lg border p-3.5 shadow-[var(--shadow-overlay)]',
        variantClasses[variant],
        className,
      )}
    >
      {icon && <span className="mt-0.5 shrink-0">{icon}</span>}
      <div className="min-w-0 flex-1 space-y-1 text-sm">
        <div className="font-medium leading-snug">{title}</div>
        {description && <div className="text-xs opacity-90">{description}</div>}
        {action && <div className="pt-1">{action}</div>}
      </div>
      <button
        type="button"
        onClick={() => onOpenChange(false)}
        aria-label={dismissLabel}
        className="shrink-0 rounded-md p-1 opacity-75 transition-opacity hover:bg-black/5 hover:opacity-100 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <X aria-hidden="true" className="size-4" />
      </button>
    </div>,
    document.body,
  )
}
