import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { test } from '@playwright/test'
import { checkAxe, checkCrash, checkKeyboard, checkOverflow, checkTargets } from './checks'
import { mockApi, signIn } from './mock-api'
import { AUDIT_ROUTES, AUDIT_WIDTHS, AXE_WIDTHS, routeSlug, VIEWPORT_HEIGHT } from './routes'

export const OUTPUT_DIR = path.resolve(import.meta.dirname, '../../audit-output')

/** Lọc route khi rà 1 phần: `AUDIT_ONLY=/cart,/admin` (khớp tiền tố đường dẫn). */
const only = (process.env.AUDIT_ONLY ?? '').split(',').map((s) => s.trim()).filter(Boolean)
/** Chụp ảnh toàn trang tốn CPU & đĩa → chỉ bật khi cần xem: `AUDIT_SCREENSHOTS=1`. */
const screenshots = process.env.AUDIT_SCREENSHOTS === '1'

const routes = only.length ? AUDIT_ROUTES.filter((r) => only.some((prefix) => r.path.startsWith(prefix))) : AUDIT_ROUTES

for (const route of routes) {
  test(`${route.role} ${route.path}`, async ({ page }, testInfo) => {
    // Tên project (chromium / firefox / edge / webkit) — Edge cũng có browserName 'chromium' nên không dùng browserName.
    const browserName = testInfo.project.name
    test.setTimeout(180_000)
    await signIn(page, route.role)
    await mockApi(page, route.role)

    const results = []
    for (const width of AUDIT_WIDTHS) {
      await page.setViewportSize({ width, height: VIEWPORT_HEIGHT[width] })
      await page.goto(route.path, { waitUntil: 'networkidle' })
      // Chờ skeleton / font ổn định; reducedMotion (config) tắt hiệu ứng & carousel tự chạy.
      await page.waitForTimeout(300)

      const crash = await checkCrash(page)
      const overflow = await checkOverflow(page)
      // axe nặng nhất → chỉ chạy ở các độ rộng đại diện (mobile / sidebar thu gọn / desktop); tràn ngang vẫn kiểm cả 5.
      const axe = (AXE_WIDTHS as readonly number[]).includes(width) ? await checkAxe(page) : []
      const smallTargets = width < 768 ? await checkTargets(page) : []
      let screenshot: string | null = null
      if (screenshots) {
        screenshot = path.join('screens', browserName, `${routeSlug(route)}__${width}.jpg`)
        await page.screenshot({ path: path.join(OUTPUT_DIR, screenshot), fullPage: true, type: 'jpeg', quality: 70 })
      }
      // Bàn phím: kiểm 1 lần ở desktop (1280px) — người dùng bàn phím chủ yếu ở màn hình lớn.
      const keyboard = width === 1280 ? await checkKeyboard(page) : null
      const finalUrl = new URL(page.url()).pathname

      results.push({ width, finalUrl, crash, overflow, axe, smallTargets, keyboard, screenshot })
    }

    const dir = path.join(OUTPUT_DIR, 'results', browserName)
    await mkdir(dir, { recursive: true })
    await writeFile(
      path.join(dir, `${routeSlug(route)}.json`),
      JSON.stringify({ route, browser: browserName, results }, null, 2),
      'utf8',
    )
  })
}
