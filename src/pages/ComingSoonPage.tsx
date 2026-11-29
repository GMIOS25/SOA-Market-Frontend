import { Construction } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type nav from '@/locales/vi/nav.json'

export type NavTitleKey = `pages.${keyof typeof nav.pages}` | `items.${keyof typeof nav.items}`

/**
 * Placeholder cho route đã đăng ký nhưng chưa có màn hình. Thành viên phụ trách thay `element`
 * trong src/app/router.tsx bằng màn hình thật trong src/features/<module>/.
 */
export function ComingSoonPage({ title, task }: { title: NavTitleKey; task: string }) {
  const { t } = useTranslation()
  const { t: tNav } = useTranslation('nav')

  return (
    <section className="soa-surface mx-auto flex min-h-[40dvh] max-w-lg flex-col items-center justify-center gap-3 border-dashed p-8 text-center">
      <span aria-hidden="true" className="flex size-12 items-center justify-center rounded-lg bg-muted text-muted-foreground">
        <Construction className="size-6" />
      </span>
      <h1 className="text-xl font-semibold tracking-[-0.015em] text-foreground">{tNav(title)}</h1>
      <p className="text-sm text-muted-foreground">{t('placeholder.underConstruction')}</p>
      <span className="rounded-md border border-border bg-muted/60 px-2.5 py-1 font-mono text-xs text-muted-foreground">
        {t('placeholder.owner', { task })}
      </span>
    </section>
  )
}
