import type { ReactNode } from 'react'
import { useLocation } from 'react-router'
import { AccountNav } from '@/components/shared'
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
  const location = useLocation()
  const { accessToken } = useAuthSession()
  const showAccountNav = Boolean(accessToken) && location.pathname.startsWith('/account/')

  return (
    <>
      {(title || subtitle) && (
        <header className="mb-6 flex flex-col gap-3 border-b border-border pb-4">
          <div>
            {title && <h1 className="text-2xl font-bold tracking-[-0.02em] text-foreground">{title}</h1>}
            {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
          </div>
          {showAccountNav && <AccountNav className="self-start max-w-full" />}
        </header>
      )}

      {children}
    </>
  )
}
