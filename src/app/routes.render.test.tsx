import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderToString } from 'react-dom/server'
import { StaticRouterProvider, createStaticHandler, createStaticRouter } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'
import '@/lib/i18n'
import type { Role } from '@/lib/auth/roles'
import { clearAuthSession, lockoutAuthSession, setAuthSession } from '@/lib/auth/session'
import { routes } from './router'

/** Smoke test: render thật từng cổng theo vai trò để bắt lỗi runtime của layout/guard. */
async function render(path: string, roles?: Role[]): Promise<string> {
  if (roles) {
    setAuthSession({
      accessToken: 'access-test',
      refreshToken: 'r',
      user: { userId: 'u-test', email: 'test@soa.vn', fullName: 'Test', phone: '', createdAt: '', status: 'ACTIVE', roles },
    })
  }
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const handler = createStaticHandler(routes)
  const context = await handler.query(new Request(`http://localhost${path}`))
  if (context instanceof Response) throw new Error(`unexpected redirect ${context.status}`)
  const router = createStaticRouter(handler.dataRoutes, context)
  return renderToString(
    <QueryClientProvider client={queryClient}>
      <StaticRouterProvider router={router} context={context} hydrate={false} />
    </QueryClientProvider>,
  )
}

const FORBIDDEN = 'Không có quyền truy cập'

describe('portal rendering by role', () => {
  afterEach(() => clearAuthSession())

  it('guest sees the buyer shell with login/register', async () => {
    const html = await render('/')
    expect(html).toContain('Tìm kiếm sản phẩm')
    expect(html).toContain('Đăng nhập')
    expect(html).toContain('Danh mục sản phẩm')
  })

  it('guest is not shown protected content', async () => {
    const html = await render('/account/orders')
    expect(html).not.toContain('Đơn hàng của tôi')
  })

  it('buyer without SELLER gets 403 on the seller portal', async () => {
    expect(await render('/seller', ['BUYER'])).toContain(FORBIDDEN)
  })

  it('buyer can open the cart (BUYER-only route)', async () => {
    const html = await render('/cart', ['BUYER'])
    expect(html).toContain('Giỏ hàng')
    expect(html).not.toContain(FORBIDDEN)
  })

  it('buyer can open the checkout (BUYER-only route)', async () => {
    const html = await render('/checkout', ['BUYER'])
    expect(html).toContain('Xác nhận &amp; Đặt hàng')
    expect(html).not.toContain(FORBIDDEN)
  })

  it('guest can open the three storefront routes of T3-06 with no placeholder left (T3-06)', async () => {
    const home = await render('/')
    expect(home).toContain('Danh mục sản phẩm')
    expect(home).not.toContain('T3-06')

    const search = await render('/products?q=ao&sort=popular')
    expect(search).toContain('Kết quả tìm kiếm cho &quot;ao&quot;')
    expect(search).not.toContain('T3-06')

    const detail = await render('/products/prd-1')
    expect(detail).not.toContain(FORBIDDEN)
    expect(detail).not.toContain('T3-06')
  })

  it('buyer can open buyer orders list and order detail routes (T4-07)', async () => {
    const listHtml = await render('/account/orders', ['BUYER'])
    expect(listHtml).toContain('Đơn hàng của tôi')
    expect(listHtml).not.toContain(FORBIDDEN)

    const detailHtml = await render('/account/orders/ord-1', ['BUYER'])
    expect(detailHtml).not.toContain(FORBIDDEN)
    expect(detailHtml).not.toContain('T4-07')
  })

  it('seller gets the seller workspace with breadcrumb and portal switch', async () => {
    const html = await render('/seller/orders/so-1', ['BUYER', 'SELLER'])
    expect(html).toContain('Kênh Người bán')
    expect(html).toContain('Về sàn mua sắm')
    expect(html).toContain('aria-current="page"')
    expect(html).toContain('Quay lại danh sách đơn hàng')
  })

  it('seller can open the seller orders list (/seller/orders)', async () => {
    const html = await render('/seller/orders', ['BUYER', 'SELLER'])
    expect(html).toContain('Quản lý đơn hàng')
    expect(html).not.toContain(FORBIDDEN)
  })

  it('buyer can open buyer complaints list and detail routes (T4-11)', async () => {
    const listHtml = await render('/account/complaints', ['BUYER'])
    expect(listHtml).toContain('Khiếu nại của tôi')
    expect(listHtml).not.toContain(FORBIDDEN)
    expect(listHtml).not.toContain('T4-11')

    const detailHtml = await render('/account/complaints/cpl-1', ['BUYER'])
    expect(detailHtml).not.toContain(FORBIDDEN)
    expect(detailHtml).not.toContain('T4-11')
  })

  it('seller can open seller complaints list and detail routes (T4-11)', async () => {
    const listHtml = await render('/seller/complaints', ['BUYER', 'SELLER'])
    expect(listHtml).toContain('Quản lý khiếu nại')
    expect(listHtml).not.toContain(FORBIDDEN)
    expect(listHtml).not.toContain('T4-11')

    const detailHtml = await render('/seller/complaints/cpl-1', ['BUYER', 'SELLER'])
    expect(detailHtml).not.toContain(FORBIDDEN)
    expect(detailHtml).not.toContain('T4-11')

    expect(await render('/seller/complaints', ['BUYER'])).toContain(FORBIDDEN)
  })

  it('seller can open seller shop management (/seller/shop — T2-07)', async () => {
    const html = await render('/seller/shop', ['BUYER', 'SELLER'])
    expect(html).toContain('Quản lý gian hàng')
    expect(html).not.toContain('T2-07')
    expect(html).not.toContain(FORBIDDEN)
  })

  it('admin can open admin shops management and CS gets 403 (/admin/shops — T2-07)', async () => {
    const adminHtml = await render('/admin/shops', ['ADMINISTRATOR'])
    expect(adminHtml).toContain('Quản lý gian hàng')
    expect(adminHtml).not.toContain('T2-07')
    expect(adminHtml).not.toContain(FORBIDDEN)

    expect(await render('/admin/shops', ['CS'])).toContain(FORBIDDEN)
  })

  it('guest can open public shop route (/shops/:id — T2-07)', async () => {
    const html = await render('/shops/shop-1')
    expect(html).not.toContain('T2-07')
    expect(html).not.toContain(FORBIDDEN)
  })

  it('CS can open orders but not admin-only pages, and never sees admin-only menu items', async () => {
    const orders = await render('/admin/orders', ['CS'])
    expect(orders).not.toContain(FORBIDDEN)
    expect(orders).toContain('Hàng chờ khiếu nại')
    expect(orders).not.toContain('Tham số nghiệp vụ')

    expect(await render('/admin/users', ['CS'])).toContain(FORBIDDEN)
  })

  it('administrator sees all 4 admin menu groups', async () => {
    const html = await render('/admin/system', ['ADMINISTRATOR'])
    for (const group of ['Vận hành', 'Danh mục &amp; Kiểm duyệt', 'CSKH', 'Báo cáo &amp; Hệ thống']) {
      expect(html).toContain(group)
    }
  })

  it('CS and administrator can open complaint queue and arbitration workspace routes (T4-12), while BUYER gets 403', async () => {
    const csQueueHtml = await render('/admin/complaints/queue', ['CS'])
    expect(csQueueHtml).toContain('Hàng chờ phân xử khiếu nại')
    expect(csQueueHtml).not.toContain(FORBIDDEN)
    expect(csQueueHtml).not.toContain('T4-12')

    const csWorkspaceHtml = await render('/admin/complaints/cpl-1', ['CS'])
    expect(csWorkspaceHtml).toContain('Quay lại hàng chờ khiếu nại')
    expect(csWorkspaceHtml).not.toContain(FORBIDDEN)
    expect(csWorkspaceHtml).not.toContain('T4-12')

    const adminQueueHtml = await render('/admin/complaints/queue', ['ADMINISTRATOR'])
    expect(adminQueueHtml).toContain('Hàng chờ phân xử khiếu nại')
    expect(adminQueueHtml).not.toContain(FORBIDDEN)

    expect(await render('/admin/complaints/queue', ['BUYER'])).toContain(FORBIDDEN)
    expect(await render('/admin/complaints/cpl-1', ['BUYER'])).toContain(FORBIDDEN)
  })

  it('T2-11 review routes open for the right roles with no placeholder left, and enforce RBAC', async () => {
    const mine = await render('/account/reviews', ['BUYER'])
    expect(mine).toContain('Đánh giá của tôi')
    expect(mine).not.toContain('T2-11')
    expect(mine).not.toContain(FORBIDDEN)

    const seller = await render('/seller/reviews', ['BUYER', 'SELLER'])
    expect(seller).toContain('Đánh giá sản phẩm')
    expect(seller).not.toContain('T2-11')
    expect(seller).not.toContain(FORBIDDEN)
    expect(await render('/seller/reviews', ['BUYER'])).toContain(FORBIDDEN)

    const admin = await render('/admin/moderation/reviews', ['ADMINISTRATOR'])
    expect(admin).toContain('Kiểm duyệt đánh giá')
    expect(admin).not.toContain('T2-11')
    expect(admin).not.toContain(FORBIDDEN)
    // Kiểm duyệt đánh giá chỉ dành cho ADMINISTRATOR (03-App-Flow A7): CSKH và người mua đều bị 403.
    expect(await render('/admin/moderation/reviews', ['CS'])).toContain(FORBIDDEN)
    expect(await render('/admin/moderation/reviews', ['BUYER'])).toContain(FORBIDDEN)
  })

  it('administrator and CS can open exceptions portal (/admin/exceptions — T5-09), while BUYER gets 403', async () => {
    const adminHtml = await render('/admin/exceptions', ['ADMINISTRATOR'])
    expect(adminHtml).toContain('Quản trị ngoại lệ')
    expect(adminHtml).toContain('Khoản phải trả nhà bán')
    expect(adminHtml).not.toContain('T5-09')
    expect(adminHtml).not.toContain(FORBIDDEN)

    const csHtml = await render('/admin/exceptions', ['CS'])
    expect(csHtml).toContain('Quản trị ngoại lệ')
    expect(csHtml).not.toContain('T5-09')
    expect(csHtml).not.toContain(FORBIDDEN)

    expect(await render('/admin/exceptions', ['BUYER'])).toContain(FORBIDDEN)
  })

  it('seller and admin can open T3-07 catalog/inventory/category/moderation routes with no placeholder left', async () => {
    for (const sellerPath of ['/seller/products', '/seller/products/new', '/seller/products/prd-1/edit', '/seller/inventory']) {
      const html = await render(sellerPath, ['BUYER', 'SELLER'])
      expect(html).not.toContain(FORBIDDEN)
      expect(html).not.toContain('T3-07')
    }
    expect(await render('/seller/products', ['BUYER'])).toContain(FORBIDDEN)
    expect(await render('/seller/inventory', ['BUYER'])).toContain(FORBIDDEN)

    const catHtml = await render('/admin/categories', ['ADMINISTRATOR'])
    expect(catHtml).toContain('Quản lý cây danh mục 2 cấp')
    expect(catHtml).not.toContain(FORBIDDEN)
    expect(catHtml).not.toContain('T3-07')

    const modHtml = await render('/admin/moderation/products', ['ADMINISTRATOR'])
    expect(modHtml).toContain('Kiểm duyệt sản phẩm')
    expect(modHtml).not.toContain(FORBIDDEN)
    expect(modHtml).not.toContain('T3-07')

    expect(await render('/admin/categories', ['CS'])).toContain(FORBIDDEN)
    expect(await render('/admin/moderation/products', ['CS'])).toContain(FORBIDDEN)
  })

  it('signed-in users get the notification bell in both headers and the notification centre with no placeholder left (T3-10)', async () => {
    // Khách không có chuông; render này phải đứng trước các render có đăng nhập vì phiên được giữ trong test.
    expect(await render('/')).not.toContain('aria-label="Thông báo"')

    const centre = await render('/account/notifications', ['BUYER'])
    expect(centre).toContain('Thông báo')
    expect(centre).not.toContain(FORBIDDEN)
    expect(centre).not.toContain('T3-10')
    expect(centre).toContain('aria-label="Thông báo"')

    const seller = await render('/seller', ['BUYER', 'SELLER'])
    expect(seller).toContain('aria-label="Thông báo"')
  })

  it('seller and admin can open all T1-11 reporting, config, audit and system routes with RBAC enforced', async () => {
    const sellerHtml = await render('/seller', ['BUYER', 'SELLER'])
    expect(sellerHtml).toContain('Tổng quan hiệu suất gian hàng')
    expect(sellerHtml).not.toContain('T1-11')
    expect(sellerHtml).not.toContain(FORBIDDEN)

    const adminPaths: Array<{ path: string; expected: string }> = [
      { path: '/admin', expected: 'Báo cáo tổng quan toàn sàn' },
      { path: '/admin/orders', expected: 'Giám sát đơn hàng toàn sàn' },
      { path: '/admin/transactions', expected: 'Giám sát giao dịch thanh toán' },
      { path: '/admin/config/params', expected: 'Quản lý tham số nghiệp vụ động (PRM-01..21)' },
      { path: '/admin/audit-logs', expected: 'Nhật ký kiểm toán bất biến' },
      { path: '/admin/system', expected: 'Giám sát sức khỏe dịch vụ &amp; DLQ Replay' },
    ]
    for (const item of adminPaths) {
      const html = await render(item.path, ['ADMINISTRATOR'])
      expect(html).toContain(item.expected)
      expect(html).not.toContain('T1-11')
      expect(html).not.toContain(FORBIDDEN)
    }

    const csTx = await render('/admin/transactions', ['CS'])
    expect(csTx).toContain('Giám sát giao dịch thanh toán')
    expect(csTx).not.toContain(FORBIDDEN)

    const csAdminIndex = await render('/admin', ['CS'])
    expect(csAdminIndex).not.toContain('Báo cáo tổng quan toàn sàn')
    for (const adminOnlyPath of ['/admin/config/params', '/admin/audit-logs', '/admin/system']) {
      expect(await render(adminOnlyPath, ['CS'])).toContain(FORBIDDEN)
    }
    expect(await render('/admin', ['BUYER'])).toContain(FORBIDDEN)
    expect(await render('/seller', ['ADMINISTRATOR'])).toContain(FORBIDDEN)
  })

  it('login page explains a forced logout because the account was locked', async () => {
    lockoutAuthSession('Tài khoản của bạn đã bị khóa bởi quản trị viên.')
    expect(await render('/login')).toContain('Tài khoản của bạn đã bị khóa bởi quản trị viên')
  })

  it('unknown route renders 404 inside the buyer shell', async () => {
    expect(await render('/khong-ton-tai')).toContain('Không tìm thấy trang')
  })
})
