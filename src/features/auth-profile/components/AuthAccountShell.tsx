import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'
import { MapPin, User } from 'lucide-react'
import { useAuthSession } from '../session'

type AuthAccountShellProps = {
  children: ReactNode
  title?: string
  subtitle?: string
}

/**
 * Khung nội dung của các trang auth-profile. Header/Sidebar, `<main>` và kiểm tra đăng nhập / vai trò
 * do BuyerLayout / AdminLayout và RequireAuth / RequireRole trong router đảm nhận (T2-03).
 */
export function AuthAccountShell({ children, title, subtitle }: AuthAccountShellProps) {
  const { t } = useTranslation()
  const location = useLocation()
  const { accessToken } = useAuthSession()
  const showAccountNav = Boolean(accessToken) && location.pathname.startsWith('/account/')

  return (
    <>
      {(title || subtitle) && (
        <header className="mb-6 flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            {title && <h1 className="text-2xl font-bold tracking-[-0.02em] text-foreground">{title}</h1>}
            {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
          </div>
          {showAccountNav && (
            <nav aria-label={t('authProfile.nav.profile')} className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-border bg-card p-1">
              <Link
                to="/account/profile"
                aria-current={location.pathname === '/account/profile' ? 'page' : undefined}
                className={navPillClass(location.pathname === '/account/profile')}
              >
                <User className="size-4" aria-hidden="true" />
                <span>{t('authProfile.nav.profile')}</span>
              </Link>
              <Link
                to="/account/addresses"
                aria-current={location.pathname === '/account/addresses' ? 'page' : undefined}
                className={navPillClass(location.pathname === '/account/addresses')}
              >
                <MapPin className="size-4" aria-hidden="true" />
                <span>{t('authProfile.nav.addresses')}</span>
              </Link>
            </nav>
          )}
        </header>
      )}

      {children}
    </>
  )
}

function navPillClass(active: boolean) {
  return [
    'inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-sm font-medium transition-colors duration-120 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:outline-none',
    active ? 'bg-primary-soft text-primary' : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
  ].join(' ')
}
