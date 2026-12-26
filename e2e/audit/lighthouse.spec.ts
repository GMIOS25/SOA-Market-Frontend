import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { chromium, test } from '@playwright/test'
import lighthouse from 'lighthouse'
import { mockApi, signIn } from './mock-api'
import { AUDIT_ROUTES, routeSlug, type AuditRoute } from './routes'

const OUTPUT_DIR = path.resolve(import.meta.dirname, '../../audit-output/lighthouse')
/** Tiêu chí nghiệm thu T2-13: Lighthouse Accessibility ≥ 90 trên các luồng chính. */
export const LIGHTHOUSE_TARGET = 90

/** Luồng chính của 3 cổng (mua hàng, tài khoản, nhà bán, quản trị – CSKH). */
const MAIN_FLOWS = [
  '/',
  '/products',
  '/products/',
  '/login',
  '/register',
  '/cart',
  '/checkout',
  '/account/orders',
  '/account/reviews',
  '/seller/orders',
  '/seller/products',
  '/admin',
  '/admin/complaints/queue',
  '/admin/users',
]

const flows: AuditRoute[] = MAIN_FLOWS.map((prefix) => {
  const route = prefix.endsWith('/') && prefix !== '/'
    ? AUDIT_ROUTES.find((r) => r.path.startsWith(prefix))
    : AUDIT_ROUTES.find((r) => r.path === prefix)
  if (!route) throw new Error(`Không có route rà soát cho luồng ${prefix}`)
  return route
})

// Lighthouse rất nặng → chạy tuần tự từng trang dù config cho phép nhiều worker.
test.describe.configure({ mode: 'serial' })

for (const [index, route] of flows.entries()) {
  test(`lighthouse ${route.role} ${route.path}`, async ({ baseURL }) => {
    test.setTimeout(120_000)

    const port = 9300 + (index % 50)
    const userDataDir = await mkdtemp(path.join(os.tmpdir(), 'soa-lh-'))
    // Persistent context: tab Lighthouse mở thuộc context này → route mock & phiên đăng nhập vẫn áp dụng.
    // Lighthouse chạy được trên mọi trình duyệt nhân Chromium → dùng Edge như phần rà soát.
    const context = await chromium.launchPersistentContext(userDataDir, {
      channel: 'msedge',
      headless: true,
      args: [`--remote-debugging-port=${port}`],
    })
    try {
      await signIn(context, route.role)
      await mockApi(context, route.role)
      const result = await lighthouse(`${baseURL}${route.path}`, {
        port,
        onlyCategories: ['accessibility'],
        disableStorageReset: true,
        output: 'json',
        logLevel: 'error',
      })
      const lhr = result!.lhr
      const score = Math.round((lhr.categories.accessibility!.score ?? 0) * 100)
      // URL Lighthouse thực sự chấm — phát hiện bị chuyển hướng (VD mất phiên → /login).
      const finalPath = new URL(lhr.finalDisplayedUrl).pathname
      const failed = Object.values(lhr.audits)
        .filter((a) => a.score !== null && a.score < 1 && a.scoreDisplayMode === 'binary')
        .map((a) => ({ id: a.id, title: a.title }))
      await mkdir(OUTPUT_DIR, { recursive: true })
      await writeFile(
        path.join(OUTPUT_DIR, `${routeSlug(route)}.json`),
        JSON.stringify({ route, score, target: LIGHTHOUSE_TARGET, finalPath, failed }, null, 2),
        'utf8',
      )
      console.log(`Lighthouse a11y ${score} — ${route.path} → ${finalPath}`)
    } finally {
      await context.close()
      // Windows có thể còn khoá chrome_debug.log vài trăm ms sau khi đóng → xoá kiểu cố gắng, không làm fail test.
      await rm(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }).catch(() => {})
    }
  })
}
