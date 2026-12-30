import { describe, expect, it } from 'vitest'
import {
  MAX_DIRECT_QUANTITY,
  buildDirectCheckoutPath,
  checkoutSummaryQueryKey,
  parseDirectCheckoutSearch,
} from './direct-checkout'

const VARIANT_ID = '44444444-4444-4444-8444-444444444444'
const PRODUCT_ID = '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b'

describe('direct-checkout helpers (REQ-QOL-006)', () => {
  it('returns cart mode when mode param is absent or not buy-now', () => {
    expect(parseDirectCheckoutSearch(new URLSearchParams())).toEqual({ mode: 'cart' })
    expect(parseDirectCheckoutSearch(new URLSearchParams('mode=cart'))).toEqual({ mode: 'cart' })
  })

  it('builds and parses a valid direct checkout URL including productId', () => {
    const path = buildDirectCheckoutPath({
      variantId: VARIANT_ID,
      quantity: 3,
      productId: PRODUCT_ID,
    })
    const url = new URL(path, 'http://localhost')
    expect(url.pathname).toBe('/checkout')
    expect(parseDirectCheckoutSearch(url.searchParams)).toEqual({
      mode: 'direct',
      context: {
        items: [{ variantId: VARIANT_ID, quantity: 3 }],
        productId: PRODUCT_ID,
      },
    })
  })

  it('accepts valid direct checkout URL without productId', () => {
    const params = new URLSearchParams(`mode=buy-now&variantId=${VARIANT_ID}&quantity=1`)
    expect(parseDirectCheckoutSearch(params)).toEqual({
      mode: 'direct',
      context: {
        items: [{ variantId: VARIANT_ID, quantity: 1 }],
        productId: undefined,
      },
    })
  })

  it('returns invalid mode for malformed variantId or out-of-range quantity', () => {
    expect(
      parseDirectCheckoutSearch(
        new URLSearchParams(`mode=buy-now&variantId=not-a-uuid&quantity=2&productId=${PRODUCT_ID}`),
      ),
    ).toEqual({ mode: 'invalid', productId: PRODUCT_ID })

    expect(
      parseDirectCheckoutSearch(new URLSearchParams(`mode=buy-now&variantId=${VARIANT_ID}&quantity=0`)),
    ).toEqual({ mode: 'invalid', productId: undefined })

    expect(
      parseDirectCheckoutSearch(new URLSearchParams(`mode=buy-now&variantId=${VARIANT_ID}&quantity=-1`)),
    ).toEqual({ mode: 'invalid', productId: undefined })

    expect(
      parseDirectCheckoutSearch(new URLSearchParams(`mode=buy-now&variantId=${VARIANT_ID}&quantity=1.5`)),
    ).toEqual({ mode: 'invalid', productId: undefined })

    expect(
      parseDirectCheckoutSearch(
        new URLSearchParams(`mode=buy-now&variantId=${VARIANT_ID}&quantity=${MAX_DIRECT_QUANTITY + 1}`),
      ),
    ).toEqual({ mode: 'invalid', productId: undefined })
  })

  it('drops invalid productId in invalid mode', () => {
    expect(
      parseDirectCheckoutSearch(new URLSearchParams('mode=buy-now&variantId=bad&quantity=1&productId=bad')),
    ).toEqual({ mode: 'invalid', productId: undefined })
  })

  it('produces distinct summary query keys for cart vs direct items', () => {
    const address = {
      addressId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      line: '1 Lê Lợi',
      ward: 'Bến Nghé',
      district: 'Quận 1',
      province: 'TP. Hồ Chí Minh',
    }
    const cartKey = checkoutSummaryQueryKey({ mode: 'cart', address })
    const directKeyA = checkoutSummaryQueryKey({
      mode: 'direct',
      items: [{ variantId: VARIANT_ID, quantity: 1 }],
      address,
    })
    const directKeyB = checkoutSummaryQueryKey({
      mode: 'direct',
      items: [{ variantId: VARIANT_ID, quantity: 2 }],
      address,
    })

    expect(cartKey).not.toEqual(directKeyA)
    expect(directKeyA).not.toEqual(directKeyB)
  })
})
