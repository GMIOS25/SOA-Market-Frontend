import type { BrowserContext, Page, Route } from '@playwright/test'

/** Page hoặc BrowserContext (Lighthouse mở tab riêng → mock & phiên phải gắn ở mức context). */
type Target = Page | BrowserContext
import {
  makeCategories,
  makeProduct,
  makeProductSummary,
  makeSearchPage,
  PRODUCT_ID,
  SHOP_ID,
} from '../../src/features/catalog-inventory/test-fixtures'
import type { AuditRole } from './routes'

/** Nguồn ảnh giả (VITE_MEDIA_BASE_URL khi rà soát) — mọi ảnh sản phẩm / gian hàng trả về 1 ảnh PNG nhỏ. */
export const MEDIA_ORIGIN = 'http://media.audit.local'

// PNG 1×1 — ảnh hợp lệ để <img> tải xong, không phụ thuộc MinIO (kích thước hiển thị do CSS quyết định).
const PLACEHOLDER_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
)

const ROLES: Record<Exclude<AuditRole, 'GUEST'>, string[]> = {
  BUYER: ['BUYER'],
  SELLER: ['BUYER', 'SELLER'],
  ADMINISTRATOR: ['ADMINISTRATOR'],
}

export function sessionUser(role: Exclude<AuditRole, 'GUEST'>) {
  return {
    userId: 'bbbbbbbb-0000-4000-8000-000000000001',
    email: `${role.toLowerCase()}@soa.vn`,
    fullName: 'Nguyễn Nhật Khánh',
    phone: '0901234567',
    status: 'ACTIVE',
    roles: ROLES[role],
    createdAt: '2026-11-01T00:00:00Z',
  }
}

/** Ghi phiên vào localStorage TRƯỚC khi app chạy (cùng key với `lib/auth/session.ts`). */
export async function signIn(page: Target, role: AuditRole) {
  if (role === 'GUEST') return
  const session = { accessToken: 'audit-access', refreshToken: 'audit-refresh', user: sessionUser(role), lockNotice: null }
  await page.addInitScript((value) => {
    window.localStorage.setItem('soa_market_auth_session', value)
  }, JSON.stringify(session))
}

/** Danh sách rỗng chứa mọi dạng phân trang đang dùng trong các hợp đồng (data/pagination, items/page/total…). */
const EMPTY_LIST = {
  data: [],
  items: [],
  pagination: { page: 1, pageSize: 20, totalItems: 0, totalPages: 0 },
  page: 1,
  pageSize: 20,
  limit: 20,
  total: 0,
  totalItems: 0,
  totalPages: 0,
  unreadCount: 0,
}

const ID_SEGMENT = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function json(route: Route, body: unknown, status = 200) {
  return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
}

/**
 * API giả cho rà soát giao diện (không cần BE): storefront có dữ liệu mẫu thật; endpoint danh sách khác trả
 * danh sách rỗng (rà trạng thái rỗng); endpoint chi tiết chưa có dữ liệu mẫu trả 404 (rà trạng thái lỗi).
 * Thêm dữ liệu mẫu cho màn hình nào thì khai báo vào `FIXTURES`.
 */
export async function mockApi(page: Target, role: AuditRole) {
  const products = Array.from({ length: 10 }, (_, i) =>
    makeProductSummary({
      productId: i === 0 ? PRODUCT_ID : `0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a${String(i).padStart(2, '0')}`,
      name: i % 3 === 0 ? 'Áo thun Cotton Compact co giãn 4 chiều thoáng mát cho mùa hè năng động' : `Sản phẩm mẫu ${i + 1}`,
      minPrice: 99_000 + i * 15_000,
      maxPrice: 149_000 + i * 15_000,
    }),
  )

  const FIXTURES: Record<string, () => unknown> = {
    'GET /v1/categories': () => ({ data: makeCategories() }),
    'GET /v1/products': () => makeSearchPage(products, { pagination: { page: 1, pageSize: 20, totalItems: 48, totalPages: 3 } }),
    [`GET /v1/products/${PRODUCT_ID}`]: () => makeProduct({ description: 'Áo thun cotton 100%, co giãn 4 chiều. '.repeat(6) }),
    [`GET /v1/shops/${SHOP_ID}`]: () => ({
      shopId: SHOP_ID,
      name: 'Shop Nhật Khánh — Thời trang & Phụ kiện chính hãng',
      description: 'Chuyên thời trang cotton, giao nhanh toàn quốc.',
      status: 'ACTIVE',
      ratingAvg: 4.8,
      ratingCount: 1240,
      createdAt: '2026-01-01T00:00:00Z',
    }),
    [`GET /v1/products/${PRODUCT_ID}/reviews`]: () => ({
      data: [],
      pagination: { page: 1, pageSize: 10, totalItems: 0, totalPages: 0 },
      summary: { avgStars: 0, totalCount: 0, starCounts: {} },
    }),
    'GET /v1/users/me': () => (role === 'GUEST' ? null : sessionUser(role)),
    'GET /v1/locations/provinces': () => ({
      data: [
        { code: '30', name: 'Hồ Chí Minh', fullName: 'Thành phố Hồ Chí Minh', slug: 'ho-chi-minh', type: 'city', isCentral: true },
        { code: '01', name: 'Hà Nội', fullName: 'Thành phố Hà Nội', slug: 'ha-noi', type: 'city', isCentral: true },
        { code: '12', name: 'Đà Nẵng', fullName: 'Thành phố Đà Nẵng', slug: 'da-nang', type: 'city', isCentral: true },
      ],
    }),
    'GET /v1/locations/provinces/30/wards': () => ({
      data: [
        { code: '00002', provinceCode: '30', name: 'Dĩ An', fullName: 'Phường Dĩ An', displayFullName: 'Phường Dĩ An, Thành phố Hồ Chí Minh', slug: 'di-an', type: 'ward' },
        { code: '00077', provinceCode: '30', name: 'Thủ Đức', fullName: 'Phường Thủ Đức', displayFullName: 'Phường Thủ Đức, Thành phố Hồ Chí Minh', slug: 'thu-duc', type: 'ward' },
      ],
    }),
    // Endpoint trả 1 object (không phải danh sách) — danh sách rỗng chung sẽ làm trang crash.
    'GET /v1/seller/shop': () => ({
      shopId: SHOP_ID,
      applicationId: 'cccccccc-0000-4000-8000-000000000001',
      sellerUserId: 'bbbbbbbb-0000-4000-8000-000000000001',
      name: 'Shop Nhật Khánh — Thời trang & Phụ kiện chính hãng',
      description: 'Chuyên thời trang cotton, giao nhanh toàn quốc.',
      policy: 'Đổi trả trong 7 ngày.',
      contactEmail: 'shop@soa.vn',
      contactPhone: '0901234567',
      status: 'ACTIVE',
      ratingAvg: 4.8,
      ratingCount: 1240,
      version: 1,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-11-01T00:00:00Z',
      pickupAddress: {
        contactName: 'Nguyễn Nhật Khánh',
        phone: '0901234567',
        line: '123 Lê Lợi',
        ward: 'Phường Bến Thành',
        district: 'Quận 1',
        province: 'TP. Hồ Chí Minh',
        updatedAt: '2026-11-01T00:00:00Z',
      },
    }),
    'GET /v1/admin/system/health': () => ({
      checkedAt: '2026-11-30T03:00:00Z',
      overallStatus: 'DEGRADED',
      services: ['svc-idn', 'svc-sel', 'svc-prd', 'svc-ord', 'svc-pay', 'svc-shp', 'svc-rev', 'svc-cpl', 'svc-ntf', 'svc-rpt'].map(
        (name, i) => ({
          serviceName: name,
          status: i === 6 ? 'CRITICAL' : 'PASSING',
          passingInstances: i === 6 ? 0 : 1,
          totalInstances: 1,
          instances: [{ instanceId: `${name}-1`, address: name, port: 8080 + i, status: i === 6 ? 'critical' : 'passing', checkOutput: 'HTTP GET /health/ready: 200 OK' }],
        }),
      ),
    }),
  }

  await page.route(`${MEDIA_ORIGIN}/**`, (route) =>
    route.fulfill({ status: 200, contentType: 'image/png', body: PLACEHOLDER_PNG }),
  )

  await page.route('**/v1/**', (route) => {
    const request = route.request()
    const { pathname } = new URL(request.url())
    const method = request.method()
    const fixture = FIXTURES[`${method} ${pathname}`]
    if (fixture) return json(route, fixture())
    // Chưa từng nộp hồ sơ nhà bán → 404 (màn hình form đăng ký), đúng hành vi của SVC-SEL.
    if (method === 'GET' && pathname === '/v1/seller-applications/me') {
      return json(route, { code: 'APPLICATION_NOT_FOUND', message: 'Bạn chưa nộp hồ sơ đăng ký nhà bán.', details: [] }, 404)
    }
    if (method !== 'GET') return json(route, {})
    const last = pathname.split('/').pop() ?? ''
    if (ID_SEGMENT.test(last)) {
      return json(route, { code: 'NOT_FOUND', message: 'Không tìm thấy dữ liệu (rà soát giao diện).', details: [] }, 404)
    }
    return json(route, EMPTY_LIST)
  })
}
