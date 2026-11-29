import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { cn } from '@/lib/utils'

/** Link "Bỏ qua đến nội dung chính" cho người dùng bàn phím/trình đọc màn hình (WCAG 2.4.1). */
export function SkipToContent() {
  const { t } = useTranslation()
  return (
    <a
      href="#main"
      className="sr-only z-50 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow-md focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
    >
      {t('skipToContent')}
    </a>
  )
}

export function BrandLogo({
  to,
  compact = false,
  subtitle,
  className,
}: {
  to: string
  compact?: boolean
  subtitle?: string
  className?: string
}) {
  const { t } = useTranslation()
  const showLockupOnly = !compact && !subtitle

  if (showLockupOnly) {
    return (
      <Link
        to={to}
        className={cn(
          'group flex shrink-0 items-center rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none',
          className,
        )}
      >
        <img
          src="/images/logo-lockup.png"
          alt=""
          className="h-8 w-auto shrink-0 object-contain transition-opacity group-hover:opacity-90 sm:h-9"
        />
        <span className="sr-only">{t('appName')}</span>
      </Link>
    )
  }

  return (
    <Link
      to={to}
      className={cn(
        'group flex shrink-0 items-center gap-2.5 rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none',
        className,
      )}
    >
      <img src="/images/logo-mark.png" alt="" className="size-8 shrink-0 object-contain" />
      <span className={cn('flex flex-col leading-none', compact && 'sr-only')}>
        <span className="text-lg font-bold tracking-[-0.025em] text-foreground transition-colors group-hover:text-primary">
          {t('appName')}
        </span>
        {subtitle && (
          <span className="mt-0.5 text-[11px] font-medium text-muted-foreground">{subtitle}</span>
        )}
      </span>
    </Link>
  )
}
