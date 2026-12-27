import { Compass } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'

/** 404 — luôn nằm trong `<main>` của BuyerLayout nên chỉ dùng `<div>`, không lồng thêm `<main>`. */
export function NotFoundPage() {
  const { t } = useTranslation()

  return (
    <div className="mx-auto flex min-h-[60dvh] max-w-md items-center justify-center p-6">
      <section className="soa-surface flex w-full flex-col items-center gap-3 p-8 text-center">
        <span aria-hidden="true" className="flex size-12 items-center justify-center rounded-lg bg-muted text-muted-foreground">
          <Compass className="size-6" />
        </span>
        <span className="rounded-full border border-border bg-muted/70 px-2.5 py-0.5 font-mono text-xs font-medium text-muted-foreground">
          404
        </span>
        <h1 className="text-2xl font-bold tracking-[-0.02em] text-foreground">{t('error.notFoundTitle')}</h1>
        <p className="text-sm text-muted-foreground">{t('error.notFoundDescription')}</p>
        <Button asChild className="mt-2">
          <Link to="/">{t('error.backHome')}</Link>
        </Button>
      </section>
    </div>
  )
}
