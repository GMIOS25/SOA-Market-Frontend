import { readdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { AxeViolation, CrashResult, KeyboardResult, OverflowResult, SmallTarget } from './checks'
import type { AuditRoute } from './routes'

type WidthResult = {
  width: number
  finalUrl: string
  crash?: CrashResult
  overflow: OverflowResult
  axe: AxeViolation[]
  smallTargets: SmallTarget[]
  keyboard?: KeyboardResult | null
  screenshot: string | null
}
type RouteResult = { route: AuditRoute; browser: string; results: WidthResult[] }

const IMPACT_ORDER = ['critical', 'serious', 'moderate', 'minor', 'unknown']

type LighthouseResult = { route: AuditRoute; score: number; target: number; finalPath: string; failed: { id: string; title: string }[] }

async function loadLighthouse(outputDir: string): Promise<LighthouseResult[]> {
  const dir = path.join(outputDir, 'lighthouse')
  try {
    const files = (await readdir(dir)).filter((f) => f.endsWith('.json'))
    const out = await Promise.all(files.map(async (f) => JSON.parse(await readFile(path.join(dir, f), 'utf8')) as LighthouseResult))
    return out.sort((a, b) => a.score - b.score || a.route.path.localeCompare(b.route.path))
  } catch {
    return []
  }
}

async function loadResults(outputDir: string): Promise<RouteResult[]> {
  const base = path.join(outputDir, 'results')
  const out: RouteResult[] = []
  let browsers: string[] = []
  try {
    browsers = await readdir(base)
  } catch {
    return out
  }
  for (const browser of browsers) {
    for (const file of await readdir(path.join(base, browser))) {
      if (file.endsWith('.json')) out.push(JSON.parse(await readFile(path.join(base, browser, file), 'utf8')))
    }
  }
  return out.sort((a, b) => a.browser.localeCompare(b.browser) || a.route.path.localeCompare(b.route.path))
}

/** Gom kết quả rà soát thành `audit-output/report.md` (chạy sau toàn bộ test — globalTeardown). */
export async function writeReport(outputDir: string): Promise<string> {
  const all = await loadResults(outputDir)
  const lighthouse = await loadLighthouse(outputDir)
  const lines: string[] = []
  const now = new Date().toISOString().replace('T', ' ').slice(0, 16)
  lines.push(`# Báo cáo rà soát Responsive & WCAG 2.1 AA (T2-13)`, '', `_Tạo lúc ${now} UTC — ${all.length} lượt route × trình duyệt._`, '')

  // ---- Tổng quan ----
  const crashed = all.filter((r) => r.results.some((w) => w.crash?.crashed))
  const routesWithOverflow = all.filter((r) => r.results.some((w) => w.overflow.overflow && !w.crash?.crashed))
  const rules = new Map<string, { v: AxeViolation; hits: Set<string>; nodes: number }>()
  for (const r of all) {
    for (const w of r.results) {
      for (const v of w.axe) {
        const entry = rules.get(v.id) ?? { v, hits: new Set<string>(), nodes: 0 }
        entry.hits.add(`${r.route.path} @${w.width} (${r.browser})`)
        entry.nodes += v.nodes
        rules.set(v.id, entry)
      }
    }
  }
  lines.push('## Tổng quan', '')
  lines.push(`| Chỉ số | Kết quả |`, `| :-- | --: |`)
  lines.push(`| Route bị crash khi render | **${crashed.length}** |`)
  lines.push(`| Route có tràn ngang (ít nhất 1 độ rộng) | **${routesWithOverflow.length}** / ${all.length} |`)
  lines.push(`| Quy tắc WCAG bị vi phạm (axe) | **${rules.size}** |`)
  for (const impact of IMPACT_ORDER) {
    const n = [...rules.values()].filter((e) => e.v.impact === impact).length
    if (n) lines.push(`| — mức ${impact} | ${n} |`)
  }
  const smallTotal = all.reduce((sum, r) => sum + r.results.reduce((s, w) => s + w.smallTargets.length, 0), 0)
  lines.push(`| Vùng bấm < 24px (màn < 768px) | ${smallTotal} |`)
  const keyboardRows = all.flatMap((r) => r.results.filter((w) => w.keyboard).map((w) => ({ r, k: w.keyboard! })))
  const noRing = keyboardRows.reduce((s, x) => s + x.k.missingFocusRing.length, 0)
  const noTab = keyboardRows.filter((x) => x.k.tabStops === 0).length
  lines.push(`| Phần tử thiếu focus ring (Tab @1280px) | **${noRing}** |`)
  lines.push(`| Trang không Tab tới được phần tử nào | ${noTab} |`)
  if (lighthouse.length) {
    const passed = lighthouse.filter((l) => l.score >= l.target).length
    lines.push(`| Lighthouse Accessibility ≥ ${lighthouse[0]!.target} (luồng chính) | **${passed} / ${lighthouse.length}** — thấp nhất ${lighthouse[0]!.score} |`)
  }
  lines.push('')

  // ---- Lighthouse ----
  if (lighthouse.length) {
    lines.push('## Lighthouse Accessibility — luồng chính (tiêu chí nghiệm thu T2-13)', '')
    lines.push('| Vai trò | Route | Điểm | Đạt ≥ 90 | Mục bị trừ điểm |', '| :-- | :-- | --: | :-: | :-- |')
    for (const l of lighthouse) {
      const redirect = l.finalPath !== l.route.path.split('?')[0] ? ` (chấm ở \`${l.finalPath}\`)` : ''
      lines.push(`| ${l.route.role} | \`${l.route.path}\`${redirect} | **${l.score}** | ${l.score >= l.target ? '✅' : '❌'} | ${l.failed.map((f) => `\`${f.id}\``).join(', ') || '—'} |`)
    }
    lines.push('')
  }

  // ---- Crash ----
  if (crashed.length) {
    lines.push('## ⛔ Trang bị crash khi render', '', 'Kiểm tra khác trên các trang này không có ý nghĩa cho tới khi hết crash (có thể do dữ liệu mẫu chưa khớp hình dạng API).', '')
    for (const r of crashed) {
      const w = r.results.find((x) => x.crash?.crashed)!
      lines.push(`- **${r.browser}** \`${r.route.path}\` — ${w.crash!.message}`)
    }
    lines.push('')
  }

  // ---- Bảng theo route ----
  lines.push('## Theo route', '', '| Trình duyệt | Vai trò | Route | Tràn ngang | Lỗi axe (quy tắc) | Vùng bấm nhỏ | Tab / thiếu focus ring | Ghi chú |', '| :-- | :-- | :-- | :-- | --: | --: | :-- | :-- |')
  for (const r of all) {
    const overflowWidths = r.results.filter((w) => w.overflow.overflow).map((w) => w.width)
    const ruleIds = new Set(r.results.flatMap((w) => w.axe.map((v) => v.id)))
    const small = r.results.reduce((s, w) => s + w.smallTargets.length, 0)
    const redirected = r.results.find((w) => w.finalUrl !== r.route.path.split('?')[0])
    const kb = r.results.find((w) => w.keyboard)?.keyboard
    lines.push(
      `| ${r.browser} | ${r.route.role} | \`${r.route.path}\` | ${overflowWidths.length ? `❌ ${overflowWidths.join(', ')}` : '✅'} | ${ruleIds.size || '✅'} | ${small || '—'} | ${kb ? `${kb.tabStops} / ${kb.missingFocusRing.length ? `❌ ${kb.missingFocusRing.length}` : '✅'}` : '—'} | ${redirected ? `chuyển tới \`${redirected.finalUrl}\`` : ''} |`,
    )
  }
  lines.push('')

  // ---- Lỗi axe theo quy tắc ----
  lines.push('## Lỗi WCAG theo quy tắc (sửa 1 lần ở component chung)', '')
  const sortedRules = [...rules.values()].sort(
    (a, b) => IMPACT_ORDER.indexOf(a.v.impact) - IMPACT_ORDER.indexOf(b.v.impact) || b.hits.size - a.hits.size,
  )
  if (!sortedRules.length) lines.push('Không có vi phạm. ✅', '')
  for (const { v, hits, nodes } of sortedRules) {
    lines.push(`### \`${v.id}\` — ${v.impact}`, '', `${v.help} ([chi tiết](${v.helpUrl}))`, '')
    lines.push(`- ${hits.size} lượt route × độ rộng, ${nodes} phần tử. Ví dụ phần tử: ${v.targets.map((t) => `\`${t}\``).join(', ')}`)
    lines.push(`- Gặp ở: ${[...hits].slice(0, 12).join('; ')}${hits.size > 12 ? ` … (+${hits.size - 12})` : ''}`, '')
  }

  // ---- Tràn ngang ----
  lines.push('## Tràn ngang', '')
  if (!routesWithOverflow.length) lines.push('Không có route nào tràn ngang. ✅', '')
  for (const r of routesWithOverflow) {
    for (const w of r.results.filter((x) => x.overflow.overflow)) {
      lines.push(
        `- **${r.browser}** \`${r.route.path}\` @${w.width}px — scrollWidth ${w.overflow.scrollWidth} > ${w.overflow.clientWidth}: ${w.overflow.offenders.map((o) => `\`${o}\``).join(', ') || '(không xác định được phần tử)'}${w.screenshot ? ` — ảnh: \`${w.screenshot}\`` : ''}`,
      )
    }
  }
  lines.push('')

  // ---- Bàn phím ----
  lines.push('## Điều hướng bàn phím — phần tử thiếu focus ring (Tab @1280px)', '')
  const ringRows = keyboardRows.filter((x) => x.k.missingFocusRing.length)
  if (!ringRows.length) lines.push('Mọi phần tử Tab tới đều có focus ring nhìn thấy được. ✅', '')
  for (const { r, k } of ringRows) {
    lines.push(`- **${r.browser}** \`${r.route.path}\` (${k.tabStops} lần Tab): ${k.missingFocusRing.map((m) => `\`${m.selector}\` "${m.text}"`).join(', ')}`)
  }
  lines.push('')

  // ---- Vùng bấm nhỏ ----
  lines.push('## Vùng bấm nhỏ hơn 24×24px (màn < 768px)', '')
  const smallRows = all.flatMap((r) =>
    r.results.flatMap((w) => w.smallTargets.map((t) => ({ r, w, t }))),
  )
  if (!smallRows.length) lines.push('Không có. ✅', '')
  for (const { r, w, t } of smallRows.slice(0, 200)) {
    lines.push(`- ${r.browser} \`${r.route.path}\` @${w.width}: \`${t.selector}\` ${t.width}×${t.height}px — "${t.text}"`)
  }
  if (smallRows.length > 200) lines.push(`- … (+${smallRows.length - 200})`)
  lines.push('')

  const file = path.join(outputDir, 'report.md')
  await writeFile(file, lines.join('\n'), 'utf8')
  return file
}
