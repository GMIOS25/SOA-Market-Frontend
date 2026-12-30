import { Construction } from 'lucide-react'
import { useTranslation } from 'react-i18next'

export type FeaturePlaceholderPageProps = {
  title: string
  owner?: string
}

/** Trang chờ an toàn cho các route v2 đang sau feature flag (V2-P0-T11.2/T11.5). */
export function FeaturePlaceholderPage({ title, owner }: FeaturePlaceholderPageProps) {
  const { t } = useTranslation()

  return (
    <div className="mx-auto flex min-h-[50dvh] max-w-lg items-center justify-center p-6">
      <section className="soa-surface flex w-full flex-col items-center gap-3 p-8 text-center">
        <span aria-hidden="true" className="flex size-12 items-center justify-center rounded-lg bg-muted text-muted-foreground">
          <Construction className="size-6" />
        </span>
        <h1 className="text-xl font-semibold tracking-[-0.02em] text-foreground">{title}</h1>
        <p className="text-sm text-muted-foreground">{t('placeholder.underConstruction')}</p>
        {owner ? (
          <p className="text-xs text-muted-foreground">{t('placeholder.owner', { task: owner })}</p>
        ) : null}
      </section>
    </div>
  )
}
