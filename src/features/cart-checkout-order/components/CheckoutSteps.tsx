import { Check } from 'lucide-react'
import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { cn } from '@/lib/utils'

export type CheckoutStepsProps = {
  currentStep: 1 | 2 | 3
  mode?: 'cart' | 'direct'
  backTo?: string
  className?: string
}

/**
 * Hiển thị tiến trình 3 màn hình cốt lõi (NFR-USA-002):
 * 1. Giỏ hàng (/cart) hoặc Sản phẩm (/products/:id) → 2. Đặt hàng (/checkout) → 3. Thanh toán.
 */
export function CheckoutSteps({ currentStep, mode = 'cart', backTo, className }: CheckoutStepsProps) {
  const { t } = useTranslation('checkout')

  const firstLabel = mode === 'direct' ? t('steps.shortProduct') : t('steps.shortCart')
  const firstTo = currentStep === 2 ? (mode === 'direct' ? (backTo ?? '/products') : '/cart') : undefined

  const steps = [
    { step: 1 as const, label: firstLabel, to: firstTo },
    { step: 2 as const, label: t('steps.shortCheckout'), to: undefined },
    { step: 3 as const, label: t('steps.shortPayment'), to: undefined },
  ]

  return (
    <nav aria-label={t('steps.ariaLabel')} className={cn('min-w-0 shrink-0', className)}>
      <ol className="flex flex-wrap items-center gap-1.5 text-xs sm:gap-2 sm:text-sm">
        {steps.map((item, idx) => {
          const isCurrent = item.step === currentStep
          const isDone = item.step < currentStep
          const pillClass = cn(
            'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium whitespace-nowrap transition-colors duration-120',
            isCurrent && 'border-primary bg-primary-soft text-primary',
            isDone && 'border-status-success-border bg-status-success text-status-success-foreground hover:opacity-90',
            !isCurrent && !isDone && 'border-border bg-card text-muted-foreground',
          )

          const content = (
            <>
              <span
                aria-hidden="true"
                className={cn(
                  'flex size-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold tabular-nums',
                  isCurrent && 'bg-primary text-primary-foreground',
                  isDone && 'bg-status-success-foreground text-card',
                  !isCurrent && !isDone && 'bg-muted text-muted-foreground',
                )}
              >
                {isDone ? <Check className="size-2.5" /> : item.step}
              </span>
              <span>{item.label}</span>
            </>
          )

          return (
            <Fragment key={item.step}>
              {idx > 0 && (
                <li aria-hidden="true" className="hidden h-px w-4 bg-border sm:block" />
              )}
              <li className="flex items-center">
                {item.to ? (
                  <Link
                    to={item.to}
                    className={cn(pillClass, 'focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none')}
                  >
                    {content}
                  </Link>
                ) : (
                  <span aria-current={isCurrent ? 'step' : undefined} className={pillClass}>
                    {content}
                  </span>
                )}
              </li>
            </Fragment>
          )
        })}
      </ol>
    </nav>
  )
}
