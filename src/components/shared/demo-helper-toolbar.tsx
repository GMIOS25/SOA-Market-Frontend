import { Activity, ExternalLink, FlaskConical, HardDrive, Mail, Network, Route, Wrench, X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { MockControlPanel } from '@/features/payment-shipping/MockControlPanel'
import { useAuthSession } from '@/lib/auth/session'
import { env } from '@/lib/env'

/**
 * Thanh công cụ hỗ trợ trình diễn học phần SOA (`VITE_DEMO_MODE=true`, 04-UI-UX-Design-Brief §7.4, T2-14).
 * Mở nhanh Mailpit, Consul, Grafana, Traefik, MinIO và bảng điều khiển MockPayment / MockShipping.
 */
export function DemoHelperToolbar() {
  const { t } = useTranslation('paymentShipping')
  const session = useAuthSession()
  const [expanded, setExpanded] = useState(false)
  const [mockOpen, setMockOpen] = useState(false)

  const links = [
    { label: t('demo.toolbar.mailpit'), href: env.mailpitUrl, icon: Mail },
    { label: t('demo.toolbar.consul'), href: env.consulUrl, icon: Network },
    { label: t('demo.toolbar.grafana'), href: env.grafanaUrl, icon: Activity },
    { label: t('demo.toolbar.traefik'), href: env.traefikUrl, icon: Route },
    { label: t('demo.toolbar.minio'), href: env.minioUrl, icon: HardDrive },
  ]

  return (
    <>
      <aside
        aria-label={t('demo.toolbar.heading')}
        className="fixed right-4 bottom-20 z-30 flex flex-col items-end gap-2 lg:bottom-4"
      >
        {expanded && (
          <div className="w-64 rounded-lg border border-border bg-card p-3 shadow-[var(--shadow-overlay)]">
            <div className="mb-2 flex items-center justify-between border-b border-border pb-2">
              <span className="text-xs font-semibold text-foreground">{t('demo.toolbar.heading')}</span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-6"
                aria-label={t('demo.toolbar.close')}
                onClick={() => setExpanded(false)}
              >
                <X aria-hidden="true" className="size-3.5" />
              </Button>
            </div>

            <ul className="space-y-1">
              {links.map((item) => (
                <li key={item.href}>
                  <a
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between rounded-md px-2 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    <span className="flex items-center gap-2">
                      <item.icon aria-hidden="true" className="size-3.5 text-primary" />
                      {item.label}
                    </span>
                    <ExternalLink aria-hidden="true" className="size-3 text-muted-foreground" />
                  </a>
                </li>
              ))}
            </ul>

            <div className="mt-2.5 border-t border-border pt-2.5">
              {session.accessToken ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="w-full justify-start gap-2 text-xs"
                  onClick={() => {
                    setExpanded(false)
                    setMockOpen(true)
                  }}
                >
                  <FlaskConical aria-hidden="true" className="size-3.5 text-cta" />
                  {t('demo.toolbar.mockPanel')}
                </Button>
              ) : (
                <p className="text-[11px] leading-snug text-muted-foreground">{t('demo.toolbar.loginHint')}</p>
              )}
            </div>
          </div>
        )}

        <Button
          type="button"
          size="sm"
          variant="outline"
          aria-expanded={expanded}
          aria-label={t('demo.toolbar.toggle')}
          onClick={() => setExpanded((prev) => !prev)}
          className="gap-1.5 border-primary/30 bg-card text-foreground shadow-[var(--shadow-overlay)] hover:bg-primary-soft"
        >
          <Wrench aria-hidden="true" className="size-3.5 text-primary" />
          <span className="text-xs font-semibold">{t('demo.toolbar.toggle')}</span>
        </Button>
      </aside>

      <MockControlPanel hideTrigger open={mockOpen} onOpenChange={setMockOpen} />
    </>
  )
}
