import { lazy, Suspense, useEffect, useRef } from 'react'
import { Outlet, ScrollRestoration, useLocation, useNavigate } from 'react-router'
import { loginPathFor } from '@/app/redirects'
import { TooltipProvider } from '@/components/ui/tooltip'
import { getAuthSession, subscribeAuthSession } from '@/lib/auth/session'
import { env } from '@/lib/env'
import { queryClient } from '@/lib/query-client'

const DemoHelperToolbar = lazy(async () => ({
  default: (await import('@/components/shared/demo-helper-toolbar')).DemoHelperToolbar,
}))

/**
 * Phản ứng toàn cục khi phiên thay đổi:
 *  - Bị khóa (authFetch gọi lockoutAuthSession, kể cả đang ở trang công khai) → về /login?redirect=...,
 *    LoginPage hiện banner đỏ từ `lockNotice` (FR-ACC-006). Hết phiên thường do RequireAuth tự đưa về /login.
 *  - Đổi người dùng / đăng xuất → xóa cache TanStack Query để không lộ dữ liệu của phiên trước.
 */
function SessionWatcher() {
  const navigate = useNavigate()
  const location = useLocation()
  const locationRef = useRef(location)

  useEffect(() => {
    locationRef.current = location
  }, [location])

  useEffect(() => {
    const current = getAuthSession()
    if (
      current.accessToken &&
      current.mfaSetupRequired &&
      location.pathname !== '/account/security' &&
      location.pathname !== '/login'
    ) {
      void navigate('/account/security?setup=required', { replace: true })
    }
  }, [location.pathname, navigate])

  useEffect(() => {
    let previous = getAuthSession()
    return subscribeAuthSession(() => {
      const next = getAuthSession()
      if (previous.user?.userId !== next.user?.userId || (previous.accessToken && !next.accessToken)) queryClient.clear()

      const lockedOut = Boolean(previous.accessToken) && !next.accessToken && Boolean(next.lockNotice)
      previous = next
      if (lockedOut && locationRef.current.pathname !== '/login') {
        void navigate(loginPathFor(locationRef.current), { replace: true })
        return
      }
      if (
        next.accessToken &&
        next.mfaSetupRequired &&
        locationRef.current.pathname !== '/account/security' &&
        locationRef.current.pathname !== '/login'
      ) {
        void navigate('/account/security?setup=required', { replace: true })
      }
    })
  }, [navigate])

  return null
}

export function RootLayout() {
  return (
    <TooltipProvider delayDuration={300}>
      <SessionWatcher />
      <ScrollRestoration />
      <Outlet />
      {env.demoMode && <Suspense fallback={null}><DemoHelperToolbar /></Suspense>}
    </TooltipProvider>
  )
}
