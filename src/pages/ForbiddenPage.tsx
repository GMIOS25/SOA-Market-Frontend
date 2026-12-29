import { ShieldAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { homePathFor } from '@/lib/auth/roles'
import { useAuthSession } from '@/lib/auth/session'
import { useInsideLayoutMain } from '@/layouts/layout-context'

/** 403 — truy cập route sai vai trò (03-App-Flow §2 Route Guard). */
export function ForbiddenPage() {
  const { t } = useTranslation()
  const { user } = useAuthSession()
  const insideLayoutMain = useInsideLayoutMain()
  // Đứng một mình (guard chặn trước layout) thì tự mở `<main>`; nằm trong layout thì không lồng `<main>`.
  const Frame = insideLayoutMain ? 'div' : 'main'

  return (
    <Frame
      {...(insideLayoutMain ? {} : { id: 'main' })}
      className="mx-auto flex min-h-[60dvh] max-w-md items-center justify-center p-6"
    >
      <section className="soa-surface flex w-full flex-col items-center gap-3 p-8 text-center">
        <span
          aria-hidden="true"
          className="flex size-12 items-center justify-center rounded-lg border border-status-danger-border bg-status-danger text-status-danger-foreground"
        >
          <ShieldAlert className="size-6" />
        </span>
        <span className="rounded-full border border-status-danger-border bg-status-danger px-2.5 py-0.5 font-mono text-xs font-medium text-status-danger-foreground">
          403
        </span>
        <h1 className="text-2xl font-bold tracking-[-0.02em] text-foreground">{t('error.forbiddenTitle')}</h1>
        <p className="text-sm text-muted-foreground">{t('error.forbiddenDescription')}</p>
        <Button asChild className="mt-2">
          <Link to={homePathFor(user)}>{t('error.backToPortal')}</Link>
        </Button>
      </section>
    </Frame>
  )
}
