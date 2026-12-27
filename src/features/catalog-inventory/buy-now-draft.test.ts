// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { BUY_NOW_DRAFT_TTL_MS, clearBuyNowDraft, readBuyNowDraft, saveBuyNowDraft } from './buy-now-draft'

const PRODUCT_A = 'product-a'
const PRODUCT_B = 'product-b'

beforeEach(() => {
  window.sessionStorage.clear()
})

describe('buy-now-draft (REQ-QOL-006 A1)', () => {
  it('saves, reads purely without deleting, isolates per product, and clears explicitly', () => {
    const now = 1_700_000_000_000
    saveBuyNowDraft(
      PRODUCT_A,
      { variantId: 'var-1', selection: { Màu: 'Đen', Cỡ: 'M' }, quantity: 2 },
      now,
    )

    const firstRead = readBuyNowDraft(PRODUCT_A, now + 1000)
    const secondRead = readBuyNowDraft(PRODUCT_A, now + 2000)
    expect(firstRead).toEqual({
      variantId: 'var-1',
      selection: { Màu: 'Đen', Cỡ: 'M' },
      quantity: 2,
      savedAt: now,
    })
    expect(secondRead).toEqual(firstRead)
    expect(readBuyNowDraft(PRODUCT_B, now + 1000)).toBeNull()

    clearBuyNowDraft(PRODUCT_A)
    expect(readBuyNowDraft(PRODUCT_A, now + 3000)).toBeNull()
  })

  it('returns null after TTL expires', () => {
    const now = 1_700_000_000_000
    saveBuyNowDraft(PRODUCT_A, { variantId: 'var-1', selection: {}, quantity: 3 }, now)
    expect(readBuyNowDraft(PRODUCT_A, now + BUY_NOW_DRAFT_TTL_MS + 1)).toBeNull()
  })

  it('returns null safely on malformed JSON or invalid shape', () => {
    window.sessionStorage.setItem(`soa.buyNowDraft.v1:${PRODUCT_A}`, '{broken-json')
    expect(readBuyNowDraft(PRODUCT_A)).toBeNull()

    window.sessionStorage.setItem(`soa.buyNowDraft.v1:${PRODUCT_B}`, '["not-an-object"]')
    expect(readBuyNowDraft(PRODUCT_B)).toBeNull()
  })
})
