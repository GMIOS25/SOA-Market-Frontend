import { defineConfig, devices } from '@playwright/test'
import { MEDIA_ORIGIN } from './mock-api'

const PORT = 4180
/** Thư mục build riêng cho rà soát — không đụng `dist/` của dự án. */
const AUDIT_DIST = 'node_modules/.audit-dist'

/**
 * Rà soát T2-13 trên **Microsoft Edge** (cài sẵn trên Windows, Playwright điều khiển qua kênh `msedge`):
 *  - `npm run audit:ui`         — responsive 360–1920px, axe-core WCAG 2.1 AA, bàn phím + focus ring (48 route).
 *  - `npm run audit:lighthouse` — điểm Lighthouse Accessibility các luồng chính (chạy tuần tự, chỉ khi cần chốt).
 * Không cần BE (API giả lập trong `mock-api.ts`). Kết quả gộp ở `audit-output/report.md`.
 *
 * Tiết kiệm tài nguyên: build 1 lần rồi phục vụ bản tĩnh (vite preview) thay vì dev server; mặc định 2 trình
 * duyệt song song (`AUDIT_WORKERS`); không chụp ảnh trừ khi `AUDIT_SCREENSHOTS=1`.
 * Máy yếu / đang làm việc khác: `npm run audit:ui:low` — 1 trình duyệt, ưu tiên CPU thấp (Windows `start /low`).
 * Firefox (nghiệm thu Chrome/Firefox/Edge — Edge đã đại diện nhân Chromium): `npm run audit:ui:firefox` (chạy nhẹ như :low).
 */
export default defineConfig({
  testDir: '.',
  testMatch: ['audit.spec.ts', 'lighthouse.spec.ts'],
  outputDir: '../../test-results/audit',
  globalSetup: './setup.ts',
  globalTeardown: './teardown.ts',
  fullyParallel: true,
  workers: Number(process.env.AUDIT_WORKERS ?? 2),
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    // Tắt hiệu ứng & carousel tự chạy để kết quả ổn định (app tôn trọng prefers-reduced-motion).
    reducedMotion: 'reduce',
    locale: 'vi-VN',
    timezoneId: 'Asia/Ho_Chi_Minh',
  },
  projects: [
    {
      name: 'edge',
      use: {
        ...devices['Desktop Edge'],
        channel: 'msedge',
        // Bớt tiến trình / RAM của Edge khi rà (không cần GPU, tiện ích, đồng bộ nền).
        launchOptions: {
          args: [
            '--disable-gpu',
            '--disable-extensions',
            '--disable-background-networking',
            '--disable-sync',
            '--disable-features=msEdgeSidebarV2,EdgeCollections,msShoppingExp',
            '--no-first-run',
          ],
        },
      },
    },
    // Firefox cài sẵn trên máy, điều khiển qua WebDriver BiDi (kênh `moz-firefox`) — không tải thêm trình duyệt.
    // BiDi còn thử nghiệm, thỉnh thoảng treo khi tạo trang → cho thử lại 1 lần.
    { name: 'firefox', retries: 1, use: { ...devices['Desktop Firefox'], channel: 'moz-firefox' } },
  ],
  webServer: {
    // Bản build tĩnh nhẹ hơn nhiều so với dev server (không biên dịch lại mỗi lần tải trang).
    command: `npx vite build --outDir ${AUDIT_DIST} --emptyOutDir --logLevel warn && npx vite preview --outDir ${AUDIT_DIST} --port ${PORT} --strictPort`,
    // webServer mặc định chạy ở thư mục chứa config → trỏ về gốc dự án.
    cwd: '../..',
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    env: {
      VITE_API_BASE_URL: '',
      VITE_MEDIA_BASE_URL: `${MEDIA_ORIGIN}/public-products`,
      VITE_DEMO_MODE: 'false',
    },
  },
})
