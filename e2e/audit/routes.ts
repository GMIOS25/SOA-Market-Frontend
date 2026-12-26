import { PRODUCT_ID, SHOP_ID } from '../../src/features/catalog-inventory/test-fixtures'

/** Vai trò dùng để mở route; `GUEST` = không có phiên. */
export type AuditRole = 'GUEST' | 'BUYER' | 'SELLER' | 'ADMINISTRATOR'

export type AuditRoute = { path: string; role: AuditRole; portal: 'buyer' | 'seller' | 'admin' }

/** Độ rộng rà soát (T2-13: 360px–1920px). */
export const AUDIT_WIDTHS = [360, 768, 1024, 1280, 1920] as const

/** Độ rộng chạy axe-core: 360 (mobile), 768 (sidebar thu gọn chỉ còn icon), 1280 (desktop). */
export const AXE_WIDTHS = [360, 768, 1280] as const

/** Chiều cao khung nhìn ứng với từng độ rộng (chỉ ảnh hưởng ảnh chụp màn đầu, ảnh vẫn chụp toàn trang). */
export const VIEWPORT_HEIGHT: Record<(typeof AUDIT_WIDTHS)[number], number> = {
  360: 780,
  768: 1024,
  1024: 768,
  1280: 800,
  1920: 1080,
}

const ORDER_ID = 'aaaaaaaa-0000-4000-8000-000000000001'
const SELLER_ORDER_ID = 'aaaaaaaa-0000-4000-8000-000000000002'
const COMPLAINT_ID = 'aaaaaaaa-0000-4000-8000-000000000003'

/** Toàn bộ route của 3 cổng (03-App-Flow §1: B1–B16, S1–S7, A1–A13) + trang 404. */
export const AUDIT_ROUTES: AuditRoute[] = [
  // Cổng Người mua — khách
  { path: '/', role: 'GUEST', portal: 'buyer' },
  { path: '/products', role: 'GUEST', portal: 'buyer' },
  { path: `/products/${PRODUCT_ID}`, role: 'GUEST', portal: 'buyer' },
  { path: `/shops/${SHOP_ID}`, role: 'GUEST', portal: 'buyer' },
  { path: '/login', role: 'GUEST', portal: 'buyer' },
  { path: '/register', role: 'GUEST', portal: 'buyer' },
  { path: '/verify-otp?email=buyer%40soa.vn', role: 'GUEST', portal: 'buyer' },
  { path: '/forgot-password', role: 'GUEST', portal: 'buyer' },
  { path: '/reset-password?token=audit-token', role: 'GUEST', portal: 'buyer' },
  { path: '/khong-ton-tai', role: 'GUEST', portal: 'buyer' },

  // Cổng Người mua — đã đăng nhập
  { path: '/account/profile', role: 'BUYER', portal: 'buyer' },
  { path: '/account/addresses', role: 'BUYER', portal: 'buyer' },
  { path: '/account/notifications', role: 'BUYER', portal: 'buyer' },
  { path: '/cart', role: 'BUYER', portal: 'buyer' },
  { path: '/checkout', role: 'BUYER', portal: 'buyer' },
  { path: `/checkout/result?orderId=${ORDER_ID}`, role: 'BUYER', portal: 'buyer' },
  { path: '/account/orders', role: 'BUYER', portal: 'buyer' },
  { path: `/account/orders/${ORDER_ID}`, role: 'BUYER', portal: 'buyer' },
  { path: '/account/reviews', role: 'BUYER', portal: 'buyer' },
  { path: '/account/complaints', role: 'BUYER', portal: 'buyer' },
  { path: `/account/complaints/${COMPLAINT_ID}`, role: 'BUYER', portal: 'buyer' },
  { path: '/seller-onboarding', role: 'BUYER', portal: 'buyer' },

  // Cổng Nhà bán
  { path: '/seller', role: 'SELLER', portal: 'seller' },
  { path: '/seller/shop', role: 'SELLER', portal: 'seller' },
  { path: '/seller/products', role: 'SELLER', portal: 'seller' },
  { path: '/seller/products/new', role: 'SELLER', portal: 'seller' },
  { path: `/seller/products/${PRODUCT_ID}/edit`, role: 'SELLER', portal: 'seller' },
  { path: '/seller/inventory', role: 'SELLER', portal: 'seller' },
  { path: '/seller/orders', role: 'SELLER', portal: 'seller' },
  { path: `/seller/orders/${SELLER_ORDER_ID}`, role: 'SELLER', portal: 'seller' },
  { path: '/seller/reviews', role: 'SELLER', portal: 'seller' },
  { path: '/seller/complaints', role: 'SELLER', portal: 'seller' },
  { path: `/seller/complaints/${COMPLAINT_ID}`, role: 'SELLER', portal: 'seller' },

  // Cổng Quản trị – CSKH
  { path: '/admin', role: 'ADMINISTRATOR', portal: 'admin' },
  { path: '/admin/seller-applications', role: 'ADMINISTRATOR', portal: 'admin' },
  { path: '/admin/orders', role: 'ADMINISTRATOR', portal: 'admin' },
  { path: '/admin/transactions', role: 'ADMINISTRATOR', portal: 'admin' },
  { path: '/admin/exceptions', role: 'ADMINISTRATOR', portal: 'admin' },
  { path: '/admin/categories', role: 'ADMINISTRATOR', portal: 'admin' },
  { path: '/admin/users', role: 'ADMINISTRATOR', portal: 'admin' },
  { path: '/admin/shops', role: 'ADMINISTRATOR', portal: 'admin' },
  { path: '/admin/moderation/products', role: 'ADMINISTRATOR', portal: 'admin' },
  { path: '/admin/moderation/reviews', role: 'ADMINISTRATOR', portal: 'admin' },
  { path: '/admin/complaints/queue', role: 'ADMINISTRATOR', portal: 'admin' },
  { path: `/admin/complaints/${COMPLAINT_ID}`, role: 'ADMINISTRATOR', portal: 'admin' },
  { path: '/admin/config/params', role: 'ADMINISTRATOR', portal: 'admin' },
  { path: '/admin/audit-logs', role: 'ADMINISTRATOR', portal: 'admin' },
  { path: '/admin/system', role: 'ADMINISTRATOR', portal: 'admin' },
]

/** Tên file an toàn cho 1 route (bỏ query, thay `/` bằng `_`). */
export function routeSlug(route: AuditRoute): string {
  const clean = route.path.split('?')[0]!.replace(/^\/+|\/+$/g, '') || 'home'
  return `${route.role.toLowerCase()}__${clean.replace(/[^a-zA-Z0-9-]+/g, '_')}`
}
