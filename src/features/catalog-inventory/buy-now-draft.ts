import type { VariantSelection } from './storefront-helpers'

const STORAGE_PREFIX = 'soa.buyNowDraft.v1:'
export const BUY_NOW_DRAFT_TTL_MS = 30 * 60 * 1000

export type BuyNowDraft = {
  variantId: string
  selection: VariantSelection
  quantity: number
  savedAt: number
}

function draftKey(productId: string): string {
  return `${STORAGE_PREFIX}${productId}`
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Đọc bản nháp biến thể/số lượng đã chọn của khách (hàm thuần — không xóa để an toàn với StrictMode). */
export function readBuyNowDraft(productId: string, now = Date.now()): BuyNowDraft | null {
  if (!productId) return null
  try {
    const raw = window.sessionStorage.getItem(draftKey(productId))
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (!isPlainRecord(parsed)) return null

    const savedAt = typeof parsed.savedAt === 'number' ? parsed.savedAt : NaN
    if (!Number.isFinite(savedAt) || now - savedAt > BUY_NOW_DRAFT_TTL_MS || savedAt > now + 60_000) {
      return null
    }

    const variantId = typeof parsed.variantId === 'string' ? parsed.variantId : ''
    const quantity = typeof parsed.quantity === 'number' ? Math.trunc(parsed.quantity) : 1
    const selection: VariantSelection = {}
    if (isPlainRecord(parsed.selection)) {
      for (const [key, value] of Object.entries(parsed.selection)) {
        if (typeof value === 'string') selection[key] = value
      }
    }

    return {
      variantId,
      selection,
      quantity: Number.isInteger(quantity) && quantity >= 1 ? quantity : 1,
      savedAt,
    }
  } catch {
    return null
  }
}

/** Lưu tạm biến thể và số lượng đã chọn trước khi chuyển khách sang `/login?redirect=/products/:id`. */
export function saveBuyNowDraft(
  productId: string,
  draft: Omit<BuyNowDraft, 'savedAt'>,
  now = Date.now(),
): void {
  if (!productId) return
  try {
    const payload: BuyNowDraft = {
      variantId: draft.variantId,
      selection: draft.selection,
      quantity: Number.isInteger(draft.quantity) && draft.quantity >= 1 ? draft.quantity : 1,
      savedAt: now,
    }
    window.sessionStorage.setItem(draftKey(productId), JSON.stringify(payload))
  } catch {
    // Trình duyệt chặn sessionStorage vẫn cho phép chuyển sang trang đăng nhập.
  }
}

/** Xóa bản nháp sau khi người mua đã quay lại và khôi phục lựa chọn. */
export function clearBuyNowDraft(productId: string): void {
  if (!productId) return
  try {
    window.sessionStorage.removeItem(draftKey(productId))
  } catch {
    // Bỏ qua lỗi quyền truy cập sessionStorage.
  }
}
