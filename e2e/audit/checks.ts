import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'

export type OverflowResult = { overflow: boolean; scrollWidth: number; clientWidth: number; offenders: string[] }
export type AxeViolation = { id: string; impact: string; help: string; helpUrl: string; nodes: number; targets: string[] }
export type SmallTarget = { selector: string; width: number; height: number; text: string }
export type CrashResult = { crashed: boolean; message: string }

/** Màn hình lỗi mặc định của React Router (lỗi khi render) — ưu tiên cao nhất, che mọi kiểm tra khác. */
export async function checkCrash(page: Page): Promise<CrashResult> {
  return page.evaluate(() => {
    const heading = Array.from(document.querySelectorAll('h2, h1')).find((h) => /Unexpected Application Error/i.test(h.textContent ?? ''))
    if (!heading) return { crashed: false, message: '' }
    const detail = document.querySelector('h3, pre')?.textContent?.split('\n')[0] ?? ''
    return { crashed: true, message: detail.slice(0, 200) }
  })
}

/** Bộ quy tắc axe ứng với WCAG 2.1 mức A + AA (yêu cầu NFR-USA-004). */
export const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']

/** Kích thước vùng bấm tối thiểu cảnh báo (px) — WCAG 2.5.8 (24px); Brief yêu cầu nút chính 44px trên mobile. */
export const MIN_TARGET = 24

/**
 * Tràn ngang trang (NFR-CMP-002: không bao giờ tràn ngang 360–1920px) + liệt kê phần tử vượt mép phải.
 * Phần tử nằm trong vùng đã cắt (`overflow` ≠ visible, VD carousel, bảng cuộn ngang cục bộ) không bị tính.
 */
export async function checkOverflow(page: Page): Promise<OverflowResult> {
  return page.evaluate(() => {
    const root = document.documentElement
    const clientWidth = root.clientWidth
    const scrollWidth = Math.max(root.scrollWidth, document.body.scrollWidth)
    const describe = (el: Element) => {
      const id = el.id ? `#${el.id}` : ''
      const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/).slice(0, 3).join('.') : ''
      return `${el.tagName.toLowerCase()}${id}${cls ? `.${cls}` : ''}`
    }
    const clipped = (el: Element) => {
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        const { overflowX } = getComputedStyle(p)
        if (overflowX !== 'visible') return true
      }
      return false
    }
    const offenders: string[] = []
    if (scrollWidth > clientWidth + 1) {
      const collect = (skipClipped: boolean) => {
        const set = new Set<Element>()
        for (const el of Array.from(document.body.querySelectorAll('*'))) {
          const rect = el.getBoundingClientRect()
          if (rect.width > 0 && rect.right > clientWidth + 1 && !(skipClipped && clipped(el))) set.add(el)
        }
        return set
      }
      // Không tìm ra thủ phạm ngoài vùng cắt → liệt kê lại không lọc (VD phần tử absolute trong khung overflow).
      let wide = collect(true)
      if (wide.size === 0) wide = collect(false)
      // Chỉ báo phần tử ngoài cùng gây tràn: bỏ phần tử có tổ tiên cũng đang tràn.
      for (const el of wide) {
        let ancestor = el.parentElement
        while (ancestor && !wide.has(ancestor)) ancestor = ancestor.parentElement
        if (ancestor) continue
        offenders.push(`${describe(el)} (right=${Math.round(el.getBoundingClientRect().right)}px)`)
        if (offenders.length >= 8) break
      }
    }
    return { overflow: scrollWidth > clientWidth + 1, scrollWidth, clientWidth, offenders }
  })
}

export async function checkAxe(page: Page): Promise<AxeViolation[]> {
  const result = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
  return result.violations.map((v) => ({
    id: v.id,
    impact: v.impact ?? 'unknown',
    help: v.help,
    helpUrl: v.helpUrl,
    nodes: v.nodes.length,
    targets: v.nodes.slice(0, 5).map((n) => n.target.join(' ')),
  }))
}

/** Phần tử tương tác đang hiển thị có vùng bấm < MIN_TARGET (chỉ chạy ở màn hình cảm ứng < 768px). */
export async function checkTargets(page: Page): Promise<SmallTarget[]> {
  return page.evaluate((min) => {
    const selector = 'a[href], button, input:not([type=hidden]), select, textarea, [role=button], [role=tab], [role=link], summary'
    const out: { selector: string; width: number; height: number; text: string }[] = []
    for (const el of Array.from(document.querySelectorAll(selector))) {
      const rect = el.getBoundingClientRect()
      const style = getComputedStyle(el)
      if (rect.width === 0 || rect.height === 0 || style.visibility === 'hidden' || style.display === 'none') continue
      // Ẩn trực quan kiểu sr-only (VD link "Bỏ qua đến nội dung chính" khi chưa focus) → không phải vùng bấm.
      if (style.clip !== 'auto' && style.clip !== '' ) continue
      if (style.clipPath && style.clipPath !== 'none') continue
      // Input ẩn trực quan (sr-only) nằm trong <label> lớn hơn → vùng bấm thật là label.
      if (el.closest('label') && rect.width <= 1) continue
      if (rect.width >= min && rect.height >= min) continue
      const label = (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40)
      out.push({
        selector: `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}`,
        width: Math.round(rect.width),
        height: Math.round(rect.height),
        text: label,
      })
    }
    return out
  }, MIN_TARGET)
}

export type KeyboardIssue = { selector: string; text: string }
export type KeyboardResult = { tabStops: number; missingFocusRing: KeyboardIssue[] }

/** Số lần nhấn Tab tối đa mỗi trang (đủ phủ header + nội dung chính của các màn hình hiện có). */
export const MAX_TAB_STOPS = 40

/**
 * Điều hướng bàn phím + focus ring (T2-13, NFR-USA-004 / WCAG 2.4.7): nhấn Tab qua các phần tử tương tác và
 * so sánh kiểu hiển thị khi focus với khi bỏ focus. Không khác biệt (outline / box-shadow / viền / nền) = thiếu
 * focus ring. Input ẩn trực quan (sr-only) được xét trên phần tử cha (VD thẻ chọn loại hình dùng has-focus-visible).
 */
export async function checkKeyboard(page: Page): Promise<KeyboardResult> {
  const missing: KeyboardIssue[] = []
  const visited = new Set<string>()
  let tabStops = 0
  let last: string | null = null
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())

  for (let i = 0; i < MAX_TAB_STOPS; i += 1) {
    await page.keyboard.press('Tab')
    // Bước 1: chỉ đọc phần tử đang focus (không đụng focus — tránh làm input date quay về ô con đầu tiên).
    const current = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null
      if (!el || el === document.body) return null
      const selector = `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${el.getAttribute('href') ? `[href="${el.getAttribute('href')}"]` : ''}`
      const text = (el.getAttribute('aria-label') || el.textContent || (el as HTMLInputElement).placeholder || '')
        .trim()
        .replace(/\s+/g, ' ')
        .slice(0, 40)
      return { key: `${selector}|${text}`, selector, text }
    })
    // Focus rời trang (về <body> / thanh địa chỉ) = hết 1 vòng Tab. Firefox sau đó quay lại giữa trang với
    // :focus-visible = false → không được tiếp tục, nếu không sẽ báo nhầm "thiếu focus ring".
    if (!current) {
      if (tabStops > 0) break
      continue
    }
    // Cùng phần tử ở 2 lần Tab liên tiếp: ô con bên trong (VD ngày/tháng/năm của input date) → không tính lại.
    if (current.key === last) continue
    // Gặp lại phần tử đã kiểm = đã đi hết 1 vòng.
    if (visited.has(current.key)) break
    visited.add(current.key)
    last = current.key
    tabStops += 1

    // Bước 2 (chỉ với phần tử mới): so kiểu khi focus và khi bỏ focus, rồi trả focus lại.
    const hasRing = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement
      const cs0 = getComputedStyle(el)
      // Phần tử ẩn trực quan (sr-only) → vòng focus nằm ở phần tử cha.
      const target = cs0.clip !== 'auto' && cs0.clip !== '' ? (el.parentElement ?? el) : el
      // Tua hết transition (VD box-shadow của .soa-input) để so kiểu ở trạng thái cuối, không phải khung hình đầu.
      const snap = () => {
        document.getAnimations().forEach((a) => a.finish())
        const cs = getComputedStyle(target)
        return [cs.outlineStyle, cs.outlineWidth, cs.outlineColor, cs.boxShadow, cs.borderColor, cs.backgroundColor].join('|')
      }
      const focused = snap()
      el.blur()
      const blurred = snap()
      el.focus({ focusVisible: true } as FocusOptions)
      return focused !== blurred
    })
    if (!hasRing) missing.push({ selector: current.selector, text: current.text })
  }
  return { tabStops, missingFocusRing: missing }
}
