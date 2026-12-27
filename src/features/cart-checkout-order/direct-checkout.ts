import type { AddressDTO } from './api'

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const MAX_DIRECT_QUANTITY = 100_000

export type DirectCheckoutItemInput = {
  variantId: string
  quantity: number
}

export type DirectCheckoutContext = {
  items: DirectCheckoutItemInput[]
  productId?: string
}

export type ParsedDirectCheckout =
  | { mode: 'cart' }
  | { mode: 'direct'; context: DirectCheckoutContext }
  | { mode: 'invalid'; productId?: string }

/** Tạo URL chuyển thẳng sang `/checkout` ở chế độ Mua ngay (an toàn qua F5 và nhiều tab). */
export function buildDirectCheckoutPath(params: {
  variantId: string
  quantity: number
  productId?: string
}): string {
  const search = new URLSearchParams()
  search.set('mode', 'buy-now')
  search.set('variantId', params.variantId)
  search.set('quantity', String(params.quantity))
  if (params.productId) search.set('productId', params.productId)
  return `/checkout?${search.toString()}`
}

/** Đọc tham số chế độ Mua ngay từ query URL; tham số sai trả `invalid` thay vì rơi về giỏ hàng. */
export function parseDirectCheckoutSearch(searchParams: URLSearchParams): ParsedDirectCheckout {
  const mode = searchParams.get('mode')
  if (mode !== 'buy-now') return { mode: 'cart' }

  const rawProductId = searchParams.get('productId')?.trim() ?? ''
  const productId = UUID_PATTERN.test(rawProductId) ? rawProductId : undefined

  const variantId = searchParams.get('variantId')?.trim() ?? ''
  const rawQuantity = searchParams.get('quantity')?.trim() ?? ''
  if (!UUID_PATTERN.test(variantId) || !/^\d+$/.test(rawQuantity)) {
    return { mode: 'invalid', productId }
  }

  const quantity = Number(rawQuantity)
  if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > MAX_DIRECT_QUANTITY) {
    return { mode: 'invalid', productId }
  }

  return {
    mode: 'direct',
    context: {
      items: [{ variantId, quantity }],
      productId,
    },
  }
}

type SummaryAddressKey = Pick<AddressDTO, 'addressId' | 'line' | 'ward' | 'district' | 'province'>

/** Query key dùng chung giữa bước kiểm tra trước tại trang sản phẩm và `CheckoutPage`. */
export function checkoutSummaryQueryKey(args: {
  mode: 'cart' | 'direct'
  items?: DirectCheckoutItemInput[]
  address: SummaryAddressKey | null
}) {
  const itemsKey =
    args.mode === 'direct' && args.items
      ? args.items.map((item) => `${item.variantId}:${item.quantity}`).join(',')
      : null
  return [
    'checkout',
    'summary',
    args.mode,
    itemsKey,
    args.address?.addressId,
    args.address?.line,
    args.address?.ward,
    args.address?.district,
    args.address?.province,
  ] as const
}
