import { hasAnyRole, OPS_ROLES } from '@/lib/auth/roles'

export const DEFAULT_POST_LOGIN_PATH = '/products'
export const ADMIN_PORTAL_PATH = '/admin'

const INTERNAL_ORIGIN = 'https://soa-market.invalid'

function hasControlChar(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i)
    if (code <= 0x1f || code === 0x7f) return true
  }
  return false
}

/** `/login?redirect=<currentPath>` — dùng cho route guard & khi phiên bị thu hồi (03-App-Flow §2). */
export function loginPathFor(location: { pathname: string; search: string }): string {
  return `/login?redirect=${encodeURIComponent(location.pathname + location.search)}`
}

/** Kiểm tra và trả về đường dẫn nội bộ hợp lệ (chặn open redirect & vòng lặp `/login`). */
export function resolveInternalRedirect(target: string | null | undefined): string | null {
  if (!target || hasControlChar(target)) return null
  if (!target.startsWith('/') || target.startsWith('//') || target.startsWith('/\\')) return null
  try {
    const parsed = new URL(target, INTERNAL_ORIGIN)
    const normalizedPathname = parsed.pathname.replace(/\/+$/, '').toLowerCase() || '/'
    if (parsed.origin !== INTERNAL_ORIGIN || normalizedPathname === '/login') return null
  } catch {
    return null
  }
  return target
}

/** Chỉ cho phép redirect nội bộ — chặn open redirect kiểu `?redirect=//evil.com` hoặc `https://...`. */
export function safeRedirect(target: string | null, fallback = '/'): string {
  return resolveInternalRedirect(target) ?? fallback
}

/** Đích điều hướng sau đăng nhập (REQ-QOL-002): ưu tiên `redirect` hợp lệ, vai trò vận hành → `/admin`, còn lại → `/products`. */
export function postLoginPathFor(
  user: { roles?: readonly string[] | null } | null | undefined,
  redirectTarget: string | null | undefined,
): string {
  const safeTarget = resolveInternalRedirect(redirectTarget)
  if (safeTarget) return safeTarget
  if (hasAnyRole(user, OPS_ROLES)) return ADMIN_PORTAL_PATH
  return DEFAULT_POST_LOGIN_PATH
}
