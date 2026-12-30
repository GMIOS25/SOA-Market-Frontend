import { Loader2 } from 'lucide-react'
import { useEffect, useLayoutEffect, type ReactElement, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Outlet, useLocation, useNavigate } from 'react-router'
import { hasAnyRole, hasRole, homePathFor, type Role } from '@/lib/auth/roles'
import { useAuthSession } from '@/lib/auth/session'
import { ForbiddenPage } from '@/pages/ForbiddenPage'
import { loginPathFor } from './redirects'

const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect

/**
 * Chuyển hướng ngay khi guard vừa được gắn, trước khi trình duyệt kịp vẽ. `<Navigate>` chuyển hướng trong
 * `useEffect` (sau khi vẽ) nên khung layout quanh guard lóe lên một khung hình với `<main>` trống;
 * ở đây `<main>` luôn có chỉ báo tải cho tới khi trang đích hiện ra.
 */
export function Redirect({ to }: { to: string }) {
  const { t } = useTranslation()
  const navigate = useNavigate()

  useBeforePaint(() => {
    navigate(to, { replace: true, flushSync: true })
  }, [navigate, to])

  return (
    <div role="status" className="flex min-h-40 items-center justify-center p-6">
      <Loader2 aria-hidden="true" className="size-5 animate-spin text-muted-foreground" />
      <span className="sr-only">{t('routeGuard.pending')}</span>
    </div>
  )
}

/** Route cần đăng nhập: chưa có phiên → /login?redirect=<currentPath> (03-App-Flow §2). */
export function RequireAuth({ children }: { children?: ReactNode }) {
  const { accessToken, mfaSetupRequired } = useAuthSession()
  const location = useLocation()
  if (!accessToken) return <Redirect to={loginPathFor(location)} />
  if (mfaSetupRequired && location.pathname !== '/account/security') {
    return <Redirect to="/account/security?setup=required" />
  }
  return children ?? <Outlet />
}

/**
 * Route theo vai trò: chưa đăng nhập → /login; sai vai trò → trang 403 kèm nút về cổng hợp lệ.
 * Chỉ là lớp UX — backend vẫn tự kiểm tra RBAC & IDOR ở từng dịch vụ (SOA-R11).
 */
export function RequireRole({ roles, children }: { roles: readonly Role[]; children?: ReactNode }) {
  const { accessToken, user, mfaSetupRequired } = useAuthSession()
  const location = useLocation()
  if (!accessToken) return <Redirect to={loginPathFor(location)} />
  if (mfaSetupRequired && location.pathname !== '/account/security') {
    return <Redirect to="/account/security?setup=required" />
  }
  if (!hasAnyRole(user, roles)) return <ForbiddenPage />
  return children ?? <Outlet />
}

/** `/admin`: Quản trị viên thấy Dashboard; CSKH không có Dashboard → chuyển thẳng tới hàng chờ khiếu nại. */
export function AdminIndexGate({ dashboard }: { dashboard: ReactElement }) {
  const { user } = useAuthSession()
  return hasRole(user, 'ADMINISTRATOR') ? dashboard : <Redirect to={homePathFor(user)} />
}

/** Alias đường dẫn số ít `/product` → `/products`, giữ nguyên query/hash (REQ-QOL-002 A3). */
export function ProductAliasRedirect() {
  const { search, hash } = useLocation()
  return <Redirect to={`/products${search}${hash}`} />
}
