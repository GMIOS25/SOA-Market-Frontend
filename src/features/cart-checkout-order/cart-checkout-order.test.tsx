// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/env', () => ({
  env: {
    apiBaseUrl: 'http://api.test',
    demoMode: false,
    mediaBaseUrl: 'http://media.test/public-products',
  },
}))

import '@/lib/dayjs'
import '@/lib/i18n'
import { TooltipProvider } from '@/components/ui/tooltip'
import { clearAuthSession, setAuthSession } from '@/lib/auth/session'
import { env } from '@/lib/env'
import type {
  AddressDTO,
  CartView,
  CheckoutResult,
  CheckoutSummaryView,
  PublicShopDTO,
} from './api'
import { CartPage } from './pages/CartPage'
import { CheckoutPage } from './pages/CheckoutPage'

const SHOP_1_ID = '11111111-1111-4111-8111-111111111111'
const SHOP_2_ID = '22222222-2222-4222-8222-222222222222'
const BUYER_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const ADDR_1_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const ADDR_2_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'

function jsonResponse(body: unknown, status = 200, headers?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  })
}

function makeMultiShopCart(overrides: Partial<CartView> = {}): CartView {
  return {
    cartId: 'cart-1',
    buyerId: BUYER_ID,
    totalItemCount: 3,
    selectedCount: 2,
    selectedItemsTotal: 340_000,
    canCheckout: true,
    prdDegraded: false,
    shopGroups: [
      {
        shopId: SHOP_1_ID,
        shopStatus: 'ACTIVE',
        shopSubtotal: 240_000,
        selectedCount: 2,
        items: [
          {
            cartItemId: 'ci-1',
            variantId: 'var-1',
            productId: 'prd-1',
            shopId: SHOP_1_ID,
            productName: 'Áo thun Cotton Compact',
            variantLabel: 'Trắng / L',
            quantity: 2,
            selected: true,
            available: true,
            availableQuantity: 10,
            unitPrice: 120_000,
            lineSubtotal: 240_000,
            priceChanged: true,
            previousPrice: 100_000,
            currentPrice: 120_000,
            warnings: [
              {
                code: 'PRICE_CHANGED',
                message: 'Giá đã thay đổi từ 100.000 ₫ → 120.000 ₫',
              },
            ],
          },
          {
            cartItemId: 'ci-2',
            variantId: 'var-2',
            productId: 'prd-2',
            shopId: SHOP_1_ID,
            productName: 'Quần short kaki',
            variantLabel: 'Xám / M',
            quantity: 1,
            selected: false,
            available: false,
            availableQuantity: 0,
            unitPrice: 180_000,
            lineSubtotal: 180_000,
            priceChanged: false,
            warnings: [{ code: 'OUT_OF_STOCK', message: 'Sản phẩm đã hết hàng.' }],
          },
        ],
      },
      {
        shopId: SHOP_2_ID,
        shopStatus: 'ACTIVE',
        shopSubtotal: 100_000,
        selectedCount: 1,
        items: [
          {
            cartItemId: 'ci-3',
            variantId: 'var-3',
            productId: 'prd-3',
            shopId: SHOP_2_ID,
            productName: 'Cáp sạc USB-C 2m',
            variantLabel: 'Đen',
            quantity: 1,
            selected: true,
            available: true,
            availableQuantity: 5,
            unitPrice: 100_000,
            lineSubtotal: 100_000,
            priceChanged: false,
          },
        ],
      },
    ],
    ...overrides,
  }
}

function makeDefaultAddress(overrides: Partial<AddressDTO> = {}): AddressDTO {
  return {
    addressId: ADDR_1_ID,
    userId: BUYER_ID,
    receiver: 'Nguyễn Khánh Dương',
    phone: '0901234567',
    line: '01 Võ Văn Ngân',
    ward: 'Phường Linh Chiểu',
    district: 'TP. Thủ Đức',
    province: 'TP. Hồ Chí Minh',
    isDefault: true,
    createdAt: '2026-11-20T00:00:00Z',
    updatedAt: '2026-11-20T00:00:00Z',
    ...overrides,
  }
}

function makeCheckoutSummary(overrides: Partial<CheckoutSummaryView> = {}): CheckoutSummaryView {
  return {
    deliveryAddress: {
      contactName: 'Nguyễn Khánh Dương',
      phone: '0901234567',
      line: '01 Võ Văn Ngân',
      ward: 'Phường Linh Chiểu',
      district: 'TP. Thủ Đức',
      province: 'TP. Hồ Chí Minh',
    },
    packages: [
      {
        shopId: SHOP_1_ID,
        shopName: 'Thời Trang Tối Giản',
        items: [
          {
            cartItemId: 'ci-1',
            productId: 'prd-1',
            variantId: 'var-1',
            productName: 'Áo thun Cotton Compact',
            variantLabel: 'Trắng / L',
            unitPrice: 120_000,
            quantity: 2,
            weightGram: 400,
            lineTotal: 240_000,
          },
        ],
        itemsAmount: 240_000,
        shippingFee: 25_000,
        discountAmount: 0,
        totalAmount: 265_000,
        carrier: 'GHN',
        serviceable: true,
        isFallbackRate: false,
        estimatedDeliveryAt: '2026-11-26T00:00:00Z',
      },
      {
        shopId: SHOP_2_ID,
        shopName: 'Phụ Kiện Số B',
        items: [
          {
            cartItemId: 'ci-3',
            productId: 'prd-3',
            variantId: 'var-3',
            productName: 'Cáp sạc USB-C 2m',
            variantLabel: 'Đen',
            unitPrice: 100_000,
            quantity: 1,
            weightGram: 150,
            lineTotal: 100_000,
          },
        ],
        itemsAmount: 100_000,
        shippingFee: 32_000,
        discountAmount: 0,
        totalAmount: 132_000,
        carrier: 'GHN',
        serviceable: true,
        isFallbackRate: true,
        estimatedDeliveryAt: '2026-11-27T00:00:00Z',
      },
    ],
    itemsTotal: 340_000,
    shippingTotal: 57_000,
    grandTotal: 397_000,
    canCheckout: true,
    cacheHit: false,
    quoteExpiresAt: '2026-11-23T12:05:00Z',
    ...overrides,
  }
}

function makeCheckoutResult(): CheckoutResult {
  return {
    orderId: 'ord-1',
    orderCode: 'ORD-20261123-ABC123',
    status: 'PENDING_PAYMENT',
    itemsTotal: 340_000,
    shippingTotal: 57_000,
    grandTotal: 397_000,
    deliveryAddress: makeCheckoutSummary().deliveryAddress,
    paymentDueAt: '2026-11-23T12:15:00Z',
    sagaStep: 'PAYMENT_INITIATED',
    sellerOrders: [],
    payment: {
      paymentId: 'pay-1',
      gateway: 'MOCK_PAY',
      gatewayRef: 'MOCK-1',
      status: 'PENDING',
      amount: 397_000,
      paymentUrl: 'https://pay.mock.local/session/pay-1',
      expiresAt: '2026-11-23T12:15:00Z',
    },
    idempotentReplay: false,
    createdAt: '2026-11-23T12:00:00Z',
  }
}

function renderFeature(
  initialPath: string,
  options: { onRedirect?: (url: string) => void } = {},
) {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  })

  return render(
    <QueryClientProvider client={qc}>
      <TooltipProvider>
        <MemoryRouter initialEntries={[initialPath]}>
          <Routes>
            <Route path="/cart" element={<CartPage />} />
            <Route path="/checkout" element={<CheckoutPage onRedirect={options.onRedirect} />} />
            <Route path="/products" element={<div>Danh sách sản phẩm</div>} />
            <Route path="/products/:id" element={<div>Trang chi tiết sản phẩm</div>} />
          </Routes>
        </MemoryRouter>
      </TooltipProvider>
    </QueryClientProvider>,
  )
}

function mockShopResponse(shopId: string): PublicShopDTO | null {
  if (shopId === SHOP_1_ID) {
    return {
      shopId: SHOP_1_ID,
      name: 'Thời Trang Tối Giản',
      ratingAvg: 4.9,
      ratingCount: 120,
      createdAt: '2026-01-01T00:00:00Z',
    }
  }
  if (shopId === SHOP_2_ID) {
    return {
      shopId: SHOP_2_ID,
      name: 'Phụ Kiện Số B',
      ratingAvg: 4.8,
      ratingCount: 45,
      createdAt: '2026-01-01T00:00:00Z',
    }
  }
  return null
}

beforeEach(() => {
  setAuthSession({
    accessToken: 'jwt-buyer-test',
    refreshToken: 'rt-buyer-test',
    user: {
      userId: BUYER_ID,
      email: 'buyer@soa.vn',
      fullName: 'Nguyễn Khánh Dương',
      phone: '0901234567',
      status: 'ACTIVE',
      roles: ['BUYER'],
      createdAt: '2026-11-01T00:00:00Z',
    },
  })
})

afterEach(() => {
  vi.restoreAllMocks()
  clearAuthSession()
  cleanup()
})

describe('T4-06: Multi-Seller Cart (/cart)', () => {
  it('groups items by shop using <ShopPackageCard />, shows price change & out-of-stock warnings, and keeps unavailable items unchecked/dimmed', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const req = input as Request
      const path = new URL(req.url, 'http://localhost').pathname
      if (path === '/v1/cart' && req.method === 'GET') {
        return jsonResponse(makeMultiShopCart())
      }
      if (path.startsWith('/v1/shops/')) {
        const shopId = path.replace('/v1/shops/', '')
        const shop = mockShopResponse(shopId)
        return shop ? jsonResponse(shop) : jsonResponse({ code: 'NOT_FOUND', message: 'Not found' }, 404)
      }
      return jsonResponse({ code: 'NOT_FOUND', message: 'Unhandled' }, 404)
    })

    renderFeature('/cart')

    const shopCard1 = await screen.findByRole('article', { name: /Thời Trang Tối Giản/ })
    const shopCard2 = await screen.findByRole('article', { name: /Phụ Kiện Số B/ })

    expect(shopCard1).toBeTruthy()
    expect(shopCard2).toBeTruthy()

    // Price change warning badge
    expect(within(shopCard1).getByText('Giá đã thay đổi từ 100.000 ₫ → 120.000 ₫')).toBeTruthy()

    // Out-of-stock item is dimmed, unchecked, and disabled
    expect(within(shopCard1).getByText('Sản phẩm đã hết hàng.')).toBeTruthy()
    const unavailableItemCheckbox = screen.getByRole('checkbox', {
      name: 'Chọn Quần short kaki',
    }) as HTMLInputElement
    expect(unavailableItemCheckbox.checked).toBe(false)
    expect(unavailableItemCheckbox.disabled).toBe(true)

    const itemRows = within(shopCard1).getAllByRole('listitem')
    expect(itemRows[1]?.className).toContain('opacity-60')

    // Mobile sticky bar is present and configured for 360px
    const mobileBar = screen.getByTestId('mobile-sticky-bar')
    expect(mobileBar.className).toContain('fixed')
    expect(mobileBar.className).toContain('bottom-0')
    expect(within(mobileBar).getByText('340.000 ₫')).toBeTruthy()
  })

  it('automatically unchecks stale unavailable items that arrive selected=true', async () => {
    const staleCart = makeMultiShopCart()
    staleCart.shopGroups![0]!.items![1]!.selected = true

    const updateCalls: Array<{ path: string; body: unknown }> = []

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const req = input as Request
      const path = new URL(req.url, 'http://localhost').pathname
      if (path === '/v1/cart' && req.method === 'GET') {
        return jsonResponse(staleCart)
      }
      if (path === '/v1/cart/items/ci-2' && req.method === 'PUT') {
        const body = await req.clone().json()
        updateCalls.push({ path, body })
        return jsonResponse(makeMultiShopCart())
      }
      if (path.startsWith('/v1/shops/')) {
        const shop = mockShopResponse(path.replace('/v1/shops/', ''))
        return shop ? jsonResponse(shop) : jsonResponse({ code: 'NOT_FOUND', message: 'Not found' }, 404)
      }
      return jsonResponse({ code: 'NOT_FOUND', message: 'Unhandled' }, 404)
    })

    renderFeature('/cart')

    await waitFor(() => {
      expect(updateCalls).toEqual([{ path: '/v1/cart/items/ci-2', body: { selected: false } }])
    })
  })

  it('blocks checkout when SVC-PRD is degraded while still displaying saved cart items and retry banner', async () => {
    const degradedCart = makeMultiShopCart({
      canCheckout: false,
      prdDegraded: true,
      degradedWarning:
        'Giá và tồn kho chưa được cập nhật do dịch vụ sản phẩm tạm gián đoạn. Vui lòng làm mới giỏ hàng trước khi đặt hàng.',
    })
    let getCartCalls = 0

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const req = input as Request
      const path = new URL(req.url, 'http://localhost').pathname
      if (path === '/v1/cart' && req.method === 'GET') {
        getCartCalls += 1
        return jsonResponse(degradedCart)
      }
      if (path.startsWith('/v1/shops/')) {
        const shop = mockShopResponse(path.replace('/v1/shops/', ''))
        return shop ? jsonResponse(shop) : jsonResponse({ code: 'NOT_FOUND', message: 'Not found' }, 404)
      }
      return jsonResponse({ code: 'NOT_FOUND', message: 'Unhandled' }, 404)
    })

    const user = userEvent.setup()
    renderFeature('/cart')

    const bannerText = await screen.findByText(/dịch vụ sản phẩm tạm gián đoạn/)
    expect(bannerText).toBeTruthy()
    expect(screen.getByText('Áo thun Cotton Compact')).toBeTruthy()

    const desktopCheckoutBtn = screen.getByRole('button', { name: /Tiếp tục đặt hàng/ }) as HTMLButtonElement
    const mobileCheckoutBtn = within(screen.getByTestId('mobile-sticky-bar')).getByRole('button', {
      name: /Đặt hàng/,
    }) as HTMLButtonElement

    expect(desktopCheckoutBtn.disabled).toBe(true)
    expect(mobileCheckoutBtn.disabled).toBe(true)

    await user.click(screen.getByRole('button', { name: 'Thử tải lại khối này' }))
    await waitFor(() => expect(getCartCalls).toBe(2))
  })

  it('updates item quantity and removes items via cart API', async () => {
    const initialCart = makeMultiShopCart()
    const putPayloads: unknown[] = []
    const deletedPaths: string[] = []

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const req = input as Request
      const path = new URL(req.url, 'http://localhost').pathname
      if (path === '/v1/cart' && req.method === 'GET') {
        return jsonResponse(initialCart)
      }
      if (path === '/v1/cart/items/ci-3' && req.method === 'PUT') {
        putPayloads.push(await req.clone().json())
        const next = makeMultiShopCart({ selectedCount: 3, selectedItemsTotal: 440_000 })
        next.shopGroups![1]!.items![0]!.quantity = 2
        next.shopGroups![1]!.items![0]!.lineSubtotal = 200_000
        next.shopGroups![1]!.shopSubtotal = 200_000
        return jsonResponse(next)
      }
      if (path === '/v1/cart/items/ci-2' && req.method === 'DELETE') {
        deletedPaths.push(path)
        const next = makeMultiShopCart()
        next.shopGroups![0]!.items = [next.shopGroups![0]!.items![0]!]
        return jsonResponse(next)
      }
      if (path.startsWith('/v1/shops/')) {
        const shop = mockShopResponse(path.replace('/v1/shops/', ''))
        return shop ? jsonResponse(shop) : jsonResponse({ code: 'NOT_FOUND', message: 'Not found' }, 404)
      }
      return jsonResponse({ code: 'NOT_FOUND', message: 'Unhandled' }, 404)
    })

    const user = userEvent.setup()
    renderFeature('/cart')

    await screen.findByText('Cáp sạc USB-C 2m')
    await user.click(screen.getByRole('button', { name: 'Tăng số lượng Cáp sạc USB-C 2m' }))
    await waitFor(() => expect(putPayloads).toEqual([{ quantity: 2 }]))

    await user.click(screen.getByRole('button', { name: 'Xóa Quần short kaki khỏi giỏ hàng' }))
    await waitFor(() => expect(deletedPaths).toEqual(['/v1/cart/items/ci-2']))
  })
})

describe('T4-06: Checkout (/checkout) & <= 3 Screens Flow', () => {
  it('summarizes the selected address and requotes when switching to a saved address', async () => {
    const user = userEvent.setup()
    const quotedAddressIds: string[] = []
    const alternate = makeDefaultAddress({ addressId: ADDR_2_ID, receiver: 'Nguyễn Thanh Lan', isDefault: false })
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const request = input as Request
      const { pathname } = new URL(request.url)
      if (pathname === '/v1/users/me/addresses') {
        return jsonResponse({ data: [makeDefaultAddress(), alternate] })
      }
      if (pathname === '/v1/checkout/summary') {
        const { addressId } = await request.clone().json() as { addressId: string }
        quotedAddressIds.push(addressId)
        return jsonResponse(makeCheckoutSummary())
      }
      return jsonResponse({ code: 'NOT_FOUND', message: 'Unhandled' }, 404)
    })

    renderFeature('/checkout')
    const changeAddress = await screen.findByRole('button', { name: 'Đổi địa chỉ' })
    expect(changeAddress.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByRole('radio', { name: /Nguyễn Thanh Lan/ })).toBeNull()
    await waitFor(() => expect(quotedAddressIds).toContain(ADDR_1_ID))
    await user.click(changeAddress)
    await user.click(screen.getByRole('radio', { name: /Nguyễn Thanh Lan/ }))
    await waitFor(() => expect(quotedAddressIds.at(-1)).toBe(ADDR_2_ID))
  })

  it('offers VNPay only; the MockPayment gateway appears only in demo mode (BUG-005)', async () => {
    const mockEnv = env as unknown as { demoMode: boolean }
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const { pathname } = new URL((input as Request).url)
      if (pathname === '/v1/users/me/addresses') return jsonResponse({ data: [makeDefaultAddress()] })
      if (pathname === '/v1/checkout/summary') return jsonResponse(makeCheckoutSummary())
      return jsonResponse({ code: 'NOT_FOUND', message: 'Unhandled' }, 404)
    })

    const first = renderFeature('/checkout')
    expect(await screen.findByRole('radio', { name: /VNPay Sandbox/ })).toBeTruthy()
    expect(screen.queryByRole('radio', { name: /MockPayment/ })).toBeNull()
    first.unmount()

    mockEnv.demoMode = true
    renderFeature('/checkout')
    expect(await screen.findByRole('radio', { name: /MockPayment/ })).toBeTruthy()
    mockEnv.demoMode = false
  })

  it('shows a skeleton instead of fake 0 ₫ amounts while the checkout summary is loading (BUG-021)', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const { pathname } = new URL((input as Request).url)
      if (pathname === '/v1/users/me/addresses') return jsonResponse({ data: [makeDefaultAddress()] })
      if (pathname === '/v1/checkout/summary') return new Promise<Response>(() => {})
      return jsonResponse({ code: 'NOT_FOUND', message: 'Unhandled' }, 404)
    })

    renderFeature('/checkout')

    // Địa chỉ đã tải → báo giá đang chạy: chỉ thấy khung xương, không có "(0)" hay số 0 ₫ giả.
    expect((await screen.findAllByText('Đang tính phí vận chuyển và tổng thanh toán…')).length).toBeGreaterThan(0)
    expect(screen.getByText('Gói hàng theo từng nhà bán')).toBeTruthy()
    expect(screen.queryByText(/Gói hàng theo từng nhà bán \(\d+\)/)).toBeNull()
    expect(screen.queryByText(/0\s₫/)).toBeNull()
  })

  it('supports inline Add Address Modal on /checkout with 2-tier backend locations API and recalculates per-shop shipping fees', async () => {
    const createdAddr = makeDefaultAddress({
      addressId: ADDR_2_ID,
      receiver: 'Trần Minh Anh',
      phone: '0912345678',
      line: '123 Lê Lợi',
      ward: 'Phường Dĩ An',
      district: '',
      province: 'Thành phố Hồ Chí Minh',
      isDefault: true,
    })

    const addresses: AddressDTO[] = []
    const createdBodies: Array<{ province: string; district?: string; ward: string; line: string }> = []
    const summaryBodies: Array<{
      addressId?: string
      deliveryAddress: { contactName: string; province: string; district?: string; ward: string }
    }> = []

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const req = input as Request
      const path = new URL(req.url, 'http://localhost').pathname
      if (path === '/v1/locations/provinces' && req.method === 'GET') {
        return jsonResponse({
          data: [
            { code: '30', name: 'Hồ Chí Minh', fullName: 'Thành phố Hồ Chí Minh', slug: 'ho-chi-minh', type: 'city', isCentral: true },
            { code: '01', name: 'Hà Nội', fullName: 'Thành phố Hà Nội', slug: 'ha-noi', type: 'city', isCentral: true },
          ],
        })
      }
      if (path === '/v1/locations/provinces/30/wards' && req.method === 'GET') {
        return jsonResponse({
          data: [
            { code: '00002', provinceCode: '30', name: 'Dĩ An', fullName: 'Phường Dĩ An', displayFullName: 'Phường Dĩ An, Thành phố Hồ Chí Minh', slug: 'di-an', type: 'ward' },
            { code: '00077', provinceCode: '30', name: 'Thủ Đức', fullName: 'Phường Thủ Đức', displayFullName: 'Phường Thủ Đức, Thành phố Hồ Chí Minh', slug: 'thu-duc', type: 'ward' },
          ],
        })
      }
      if (path === '/v1/users/me/addresses' && req.method === 'GET') {
        return jsonResponse({ data: [...addresses] })
      }
      if (path === '/v1/users/me/addresses' && req.method === 'POST') {
        const body = (await req.clone().json()) as {
          province: string
          district?: string
          ward: string
          line: string
        }
        createdBodies.push(body)
        addresses.push(createdAddr)
        return jsonResponse(createdAddr, 201)
      }
      if (path === '/v1/checkout/summary' && req.method === 'POST') {
        const body = (await req.clone().json()) as {
          addressId?: string
          deliveryAddress: { contactName: string; province: string; district?: string; ward: string }
        }
        summaryBodies.push(body)
        return jsonResponse(
          makeCheckoutSummary({
            deliveryAddress: {
              contactName: body.deliveryAddress.contactName,
              phone: createdAddr.phone,
              line: createdAddr.line,
              ward: body.deliveryAddress.ward,
              district: body.deliveryAddress.district ?? '',
              province: body.deliveryAddress.province,
            },
          }),
        )
      }
      return jsonResponse({ code: 'NOT_FOUND', message: 'Unhandled' }, 404)
    })

    const user = userEvent.setup()
    renderFeature('/checkout')

    // Buyer has no address -> open inline modal
    await screen.findByText('Bạn chưa có địa chỉ giao hàng nào')
    await user.click(screen.getByRole('button', { name: 'Thêm địa chỉ giao hàng' }))

    const dialog = await screen.findByRole('dialog')
    const provinceBtn = within(dialog).getByRole('combobox', { name: 'Tỉnh/Thành phố' }) as HTMLButtonElement
    const wardBtn = within(dialog).getByRole('combobox', { name: 'Phường/Xã' }) as HTMLButtonElement

    await waitFor(() => expect(provinceBtn.disabled).toBe(false))
    expect(wardBtn.disabled).toBe(true)
    expect(wardBtn.textContent).toContain('Chọn Tỉnh/Thành phố trước')

    const receiverInput = within(dialog).getByLabelText('Người nhận')
    await user.clear(receiverInput)
    await user.type(receiverInput, 'Trần Minh Anh')
    const phoneInput = within(dialog).getByLabelText('Số điện thoại')
    await user.clear(phoneInput)
    await user.type(phoneInput, '0912345678')

    // Search without diacritics -> select Province -> Ward
    await user.click(provinceBtn)
    await user.type(within(dialog).getByRole('textbox', { name: 'Tìm kiếm Tỉnh/Thành phố' }), 'ho chi minh')
    await user.click(within(dialog).getByRole('option', { name: 'Thành phố Hồ Chí Minh' }))

    await waitFor(() => expect(wardBtn.disabled).toBe(false))
    await user.click(wardBtn)
    await user.type(within(dialog).getByRole('textbox', { name: 'Tìm kiếm Phường/Xã' }), 'di an')
    await user.click(within(dialog).getByRole('option', { name: 'Phường Dĩ An' }))

    await user.type(within(dialog).getByLabelText('Số nhà, tên đường'), '123 Lê Lợi')

    await user.click(within(dialog).getByRole('button', { name: 'Lưu & dùng địa chỉ này' }))

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(createdBodies).toHaveLength(1)
      expect(createdBodies[0]).toMatchObject({
        province: 'Thành phố Hồ Chí Minh',
        district: '',
        ward: 'Phường Dĩ An',
        line: '123 Lê Lợi',
      })
      expect(summaryBodies).toHaveLength(1)
      expect(summaryBodies[0]?.addressId).toBe(ADDR_2_ID)
      expect(summaryBodies[0]?.deliveryAddress.contactName).toBe('Trần Minh Anh')
      expect(summaryBodies[0]?.deliveryAddress.province).toBe('Thành phố Hồ Chí Minh')
    })

    // Newly saved address is auto-selected and formatted cleanly without empty district comma
    expect(screen.getByText('Trần Minh Anh')).toBeTruthy()
    expect(screen.getByText('123 Lê Lợi, Phường Dĩ An, Thành phố Hồ Chí Minh')).toBeTruthy()

    // Per-shop shipping fees rendered separately (including fallback "Phí ước tính" label)
    const pkg1 = await screen.findByRole('article', { name: /Thời Trang Tối Giản/ })
    const pkg2 = await screen.findByRole('article', { name: /Phụ Kiện Số B/ })
    expect(within(pkg1).getByText('25.000 ₫')).toBeTruthy()
    expect(within(pkg2).getByText('32.000 ₫')).toBeTruthy()
    expect(within(pkg2).getByText(/Phí ước tính/)).toBeTruthy()
  })

  it('REQ-QOL-007: resets ward on province change, handles Escape inside dialog, and surfaces validation/422 errors', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const req = input as Request
      const path = new URL(req.url, 'http://localhost').pathname
      if (path === '/v1/locations/provinces' && req.method === 'GET') {
        return jsonResponse({
          data: [
            { code: '30', name: 'Hồ Chí Minh', fullName: 'Thành phố Hồ Chí Minh', slug: 'ho-chi-minh', type: 'city', isCentral: true },
            { code: '01', name: 'Hà Nội', fullName: 'Thành phố Hà Nội', slug: 'ha-noi', type: 'city', isCentral: true },
          ],
        })
      }
      if (path === '/v1/locations/provinces/30/wards' && req.method === 'GET') {
        return jsonResponse({
          data: [
            { code: '00002', provinceCode: '30', name: 'Dĩ An', fullName: 'Phường Dĩ An', displayFullName: 'Phường Dĩ An, Thành phố Hồ Chí Minh', slug: 'di-an', type: 'ward' },
          ],
        })
      }
      if (path === '/v1/locations/provinces/01/wards' && req.method === 'GET') {
        return jsonResponse({
          data: [
            { code: '00013', provinceCode: '01', name: 'Hà Đông', fullName: 'Phường Hà Đông', displayFullName: 'Phường Hà Đông, Thành phố Hà Nội', slug: 'ha-dong', type: 'ward' },
          ],
        })
      }
      if (path === '/v1/users/me/addresses' && req.method === 'GET') {
        return jsonResponse({ data: [] })
      }
      if (path === '/v1/users/me/addresses' && req.method === 'POST') {
        return jsonResponse(
          {
            code: 'VALIDATION_ERROR',
            message: 'Địa chỉ chưa hợp lệ.',
            details: [{ field: 'ward', reason: 'Phường/Xã không được hỗ trợ' }],
          },
          422,
        )
      }
      return jsonResponse({ code: 'NOT_FOUND', message: 'Unhandled' }, 404)
    })

    const user = userEvent.setup()
    renderFeature('/checkout')

    await screen.findByText('Bạn chưa có địa chỉ giao hàng nào')
    await user.click(screen.getByRole('button', { name: 'Thêm địa chỉ giao hàng' }))

    const dialog = await screen.findByRole('dialog')
    const provinceBtn = within(dialog).getByRole('combobox', { name: 'Tỉnh/Thành phố' }) as HTMLButtonElement
    const wardBtn = within(dialog).getByRole('combobox', { name: 'Phường/Xã' }) as HTMLButtonElement

    // E1: submit empty admin fields -> keep modal open and show per-field errors
    await user.click(within(dialog).getByRole('button', { name: 'Lưu & dùng địa chỉ này' }))
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(within(dialog).getByText('Vui lòng chọn Tỉnh/Thành phố')).toBeTruthy()
    expect(within(dialog).getByText('Vui lòng chọn Phường/Xã')).toBeTruthy()
    expect(provinceBtn.getAttribute('aria-invalid')).toBe('true')
    expect(wardBtn.getAttribute('aria-invalid')).toBe('true')

    await waitFor(() => expect(provinceBtn.disabled).toBe(false))

    // Keyboard open + Escape closes dropdown ONLY, keeping modal open
    provinceBtn.focus()
    await user.keyboard('{Enter}')
    expect(provinceBtn.getAttribute('aria-expanded')).toBe('true')
    await user.keyboard('{Escape}')
    expect(provinceBtn.getAttribute('aria-expanded')).toBe('false')
    expect(screen.getByRole('dialog')).toBeTruthy()

    // Select HCM + ward via keyboard / click
    await user.click(provinceBtn)
    await user.type(within(dialog).getByRole('textbox', { name: 'Tìm kiếm Tỉnh/Thành phố' }), 'ho chi minh')
    await user.keyboard('{Enter}')
    expect(provinceBtn.textContent).toContain('Thành phố Hồ Chí Minh')

    await waitFor(() => expect(wardBtn.disabled).toBe(false))
    await user.click(wardBtn)
    await user.type(within(dialog).getByRole('textbox', { name: 'Tìm kiếm Phường/Xã' }), 'di an')
    await user.click(within(dialog).getByRole('option', { name: 'Phường Dĩ An' }))

    // Change Province -> clears Ward and loads Hanoi wards
    await user.click(provinceBtn)
    await user.type(within(dialog).getByRole('textbox', { name: 'Tìm kiếm Tỉnh/Thành phố' }), 'ha noi')
    await user.click(within(dialog).getByRole('option', { name: 'Thành phố Hà Nội' }))
    await waitFor(() => expect(wardBtn.disabled).toBe(false))
    expect(wardBtn.textContent).toContain('Chọn Phường/Xã')

    // Complete Hanoi selection and submit to verify 422 details[].field mapping
    await user.click(wardBtn)
    await user.type(within(dialog).getByRole('textbox', { name: 'Tìm kiếm Phường/Xã' }), 'ha dong')
    await user.click(within(dialog).getByRole('option', { name: 'Phường Hà Đông' }))
    await user.type(within(dialog).getByLabelText('Số nhà, tên đường'), '88 Xuân Thủy')

    await user.click(within(dialog).getByRole('button', { name: 'Lưu & dùng địa chỉ này' }))
    expect(await within(dialog).findByText('Phường/Xã không được hỗ trợ')).toBeTruthy()
    expect(wardBtn.getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByRole('dialog')).toBeTruthy()
  })

  it('sends stable Idempotency-Key across retry on 503 and changes key when payload changes', async () => {
    const idempotencyKeys: string[] = []
    let checkoutAttempt = 0
    const onRedirect = vi.fn()

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const req = input as Request
      const path = new URL(req.url, 'http://localhost').pathname
      if (path === '/v1/users/me/addresses' && req.method === 'GET') {
        return jsonResponse({ data: [makeDefaultAddress()] })
      }
      if (path === '/v1/checkout/summary' && req.method === 'POST') {
        return jsonResponse(makeCheckoutSummary())
      }
      if (path === '/v1/checkout' && req.method === 'POST') {
        checkoutAttempt += 1
        idempotencyKeys.push(req.headers.get('Idempotency-Key') ?? '')
        if (checkoutAttempt === 1) {
          return jsonResponse(
            {
              code: 'SERVICE_UNAVAILABLE',
              message: 'Hệ thống đang bận, vui lòng thử lại.',
              correlationId: 'corr-retry-1',
            },
            503,
          )
        }
        return jsonResponse(makeCheckoutResult(), 201)
      }
      return jsonResponse({ code: 'NOT_FOUND', message: 'Unhandled' }, 404)
    })

    const user = userEvent.setup()
    renderFeature('/checkout', { onRedirect })

    await screen.findByRole('article', { name: /Thời Trang Tối Giản/ })

    const placeOrderBtn = screen.getByRole('button', { name: 'Đặt hàng & Thanh toán' })
    await user.click(placeOrderBtn)

    await screen.findByText('Hệ thống đang bận, vui lòng thử lại.')
    expect(idempotencyKeys[0]).toMatch(/^[0-9a-f-]{36}$/i)

    // Retry with exact same payload -> must reuse identical Idempotency-Key
    await user.click(placeOrderBtn)
    await waitFor(() => expect(onRedirect).toHaveBeenCalledWith('https://pay.mock.local/session/pay-1'))
    expect(idempotencyKeys[1]).toBe(idempotencyKeys[0])

    // Change gateway -> must generate a new Idempotency-Key after reset/payload change
    await user.click(screen.getByRole('radio', { name: /VNPay Sandbox/ }))
    await user.click(placeOrderBtn)
    await waitFor(() => expect(idempotencyKeys).toHaveLength(3))
    expect(idempotencyKeys[2]).not.toBe(idempotencyKeys[0])
  })

  it('opens InsufficientStockDialog on 409 INSUFFICIENT_STOCK and navigates back to /cart', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const req = input as Request
      const path = new URL(req.url, 'http://localhost').pathname
      if (path === '/v1/users/me/addresses' && req.method === 'GET') {
        return jsonResponse({ data: [makeDefaultAddress()] })
      }
      if (path === '/v1/checkout/summary' && req.method === 'POST') {
        return jsonResponse(makeCheckoutSummary())
      }
      if (path === '/v1/checkout' && req.method === 'POST') {
        return jsonResponse(
          {
            code: 'INSUFFICIENT_STOCK',
            message: 'Một số sản phẩm trong giỏ hàng không đủ số lượng tồn kho.',
            correlationId: 'corr-stock-409',
            details: [{ field: 'items[0].variantId', reason: 'Chỉ còn 1 sản phẩm khả dụng' }],
          },
          409,
        )
      }
      if (path === '/v1/cart' && req.method === 'GET') {
        return jsonResponse(makeMultiShopCart())
      }
      if (path.startsWith('/v1/shops/')) {
        const shop = mockShopResponse(path.replace('/v1/shops/', ''))
        return shop ? jsonResponse(shop) : jsonResponse({ code: 'NOT_FOUND', message: 'Not found' }, 404)
      }
      return jsonResponse({ code: 'NOT_FOUND', message: 'Unhandled' }, 404)
    })

    const user = userEvent.setup()
    renderFeature('/checkout')

    await screen.findByRole('article', { name: /Thời Trang Tối Giản/ })
    await user.click(screen.getByRole('button', { name: 'Đặt hàng & Thanh toán' }))

    const modal = await screen.findByRole('dialog')
    expect(within(modal).getByText('Áo thun Cotton Compact')).toBeTruthy()
    expect(within(modal).getByText('Chỉ còn 1 sản phẩm khả dụng')).toBeTruthy()
    expect(within(modal).getByText('corr-stock-409')).toBeTruthy()

    await user.click(within(modal).getByRole('button', { name: 'Quay lại giỏ hàng điều chỉnh' }))
    expect(await screen.findByRole('heading', { name: 'Giỏ hàng' })).toBeTruthy()
  })

  it('completes Cart -> Checkout -> Payment Gateway redirect in <= 3 screens for a buyer with an address', async () => {
    const onRedirect = vi.fn()

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const req = input as Request
      const path = new URL(req.url, 'http://localhost').pathname
      if (path === '/v1/cart' && req.method === 'GET') {
        return jsonResponse(makeMultiShopCart())
      }
      if (path.startsWith('/v1/shops/')) {
        const shop = mockShopResponse(path.replace('/v1/shops/', ''))
        return shop ? jsonResponse(shop) : jsonResponse({ code: 'NOT_FOUND', message: 'Not found' }, 404)
      }
      if (path === '/v1/users/me/addresses' && req.method === 'GET') {
        return jsonResponse({ data: [makeDefaultAddress()] })
      }
      if (path === '/v1/checkout/summary' && req.method === 'POST') {
        return jsonResponse(makeCheckoutSummary())
      }
      if (path === '/v1/checkout' && req.method === 'POST') {
        return jsonResponse(makeCheckoutResult(), 201)
      }
      return jsonResponse({ code: 'NOT_FOUND', message: 'Unhandled' }, 404)
    })

    const user = userEvent.setup()
    // Screen 1: /cart
    renderFeature('/cart', { onRedirect })

    const proceedBtn = await screen.findByRole('button', { name: /Tiếp tục đặt hàng/ })
    await user.click(proceedBtn)

    // Screen 2: /checkout
    expect(await screen.findByRole('heading', { name: 'Xác nhận & Đặt hàng' })).toBeTruthy()
    await screen.findByRole('article', { name: /Thời Trang Tối Giản/ })

    // Verify 360px sticky bar on /checkout
    const mobileBar = screen.getByTestId('mobile-sticky-bar')
    expect(mobileBar.className).toContain('fixed')
    expect(within(mobileBar).getByText('397.000 ₫')).toBeTruthy()
    const mobileBtn = within(mobileBar).getByRole('button', { name: 'Đặt hàng' })
    expect(mobileBtn.className).toContain('h-11')

    // Click Place Order -> Screen 3: Payment Gateway redirect
    await user.click(screen.getByRole('button', { name: 'Đặt hàng & Thanh toán' }))
    await waitFor(() => {
      expect(onRedirect).toHaveBeenCalledWith('https://pay.mock.local/session/pay-1')
    })
  })

  it('highlights unserviceable shop on /checkout and allows removing its items', async () => {
    const unserviceableSummary = makeCheckoutSummary({
      canCheckout: false,
      shippingTotal: 25_000,
      grandTotal: 265_000,
    })
    unserviceableSummary.packages![1]!.serviceable = false
    unserviceableSummary.packages![1]!.shippingFee = 0
    unserviceableSummary.packages![1]!.totalAmount = 100_000
    unserviceableSummary.packages![1]!.unserviceableReason = 'ĐVVC không hỗ trợ giao tới huyện đảo.'

    const deselectedPaths: string[] = []
    let summaryCalls = 0

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const req = input as Request
      const path = new URL(req.url, 'http://localhost').pathname
      if (path === '/v1/users/me/addresses' && req.method === 'GET') {
        return jsonResponse({ data: [makeDefaultAddress()] })
      }
      if (path === '/v1/checkout/summary' && req.method === 'POST') {
        summaryCalls += 1
        if (summaryCalls === 1) {
          return jsonResponse(unserviceableSummary)
        }
        const singleShopSummary = makeCheckoutSummary({
          packages: [unserviceableSummary.packages![0]!],
          itemsTotal: 240_000,
          shippingTotal: 25_000,
          grandTotal: 265_000,
          canCheckout: true,
        })
        return jsonResponse(singleShopSummary)
      }
      if (path === '/v1/cart/items/ci-3' && req.method === 'PUT') {
        deselectedPaths.push(path)
        return jsonResponse(makeMultiShopCart())
      }
      return jsonResponse({ code: 'NOT_FOUND', message: 'Unhandled' }, 404)
    })

    const user = userEvent.setup()
    renderFeature('/checkout')

    const pkg2 = await screen.findByRole('article', { name: /Phụ Kiện Số B/ })
    expect(within(pkg2).getByText('ĐVVC không hỗ trợ giao tới huyện đảo.')).toBeTruthy()
    expect(
      (screen.getByRole('button', { name: 'Đặt hàng & Thanh toán' }) as HTMLButtonElement).disabled,
    ).toBe(true)

    await user.click(within(pkg2).getByRole('button', { name: 'Bỏ sản phẩm của shop này' }))
    await waitFor(() => {
      expect(deselectedPaths).toEqual(['/v1/cart/items/ci-3'])
      expect(summaryCalls).toBe(2)
    })
    await waitFor(() => {
      expect(
        (screen.getByRole('button', { name: 'Đặt hàng & Thanh toán' }) as HTMLButtonElement).disabled,
      ).toBe(false)
    })
  })
})

describe('REQ-QOL-006: Direct Checkout (Buy Now) on /checkout', () => {
  const DIRECT_PRODUCT_ID = '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b'
  const DIRECT_VARIANT_ID = '66666666-6666-4666-8666-666666666666'
  const DIRECT_URL = `/checkout?mode=buy-now&variantId=${DIRECT_VARIANT_ID}&quantity=2&productId=${DIRECT_PRODUCT_ID}`

  function makeDirectCheckoutSummary(overrides: Partial<CheckoutSummaryView> = {}): CheckoutSummaryView {
    return makeCheckoutSummary({
      packages: [
        {
          shopId: SHOP_1_ID,
          shopName: 'Thời Trang Tối Giản',
          items: [
            {
              cartItemId: '00000000-0000-0000-0000-000000000000',
              productId: DIRECT_PRODUCT_ID,
              variantId: DIRECT_VARIANT_ID,
              productName: 'Áo thun Buy Now',
              variantLabel: 'Đen / M',
              unitPrice: 130_000,
              quantity: 2,
              weightGram: 200,
              lineTotal: 260_000,
            },
          ],
          itemsAmount: 260_000,
          shippingFee: 25_000,
          discountAmount: 0,
          totalAmount: 285_000,
          carrier: 'GHN',
          serviceable: true,
          isFallbackRate: false,
          estimatedDeliveryAt: '2026-12-30T00:00:00Z',
        },
      ],
      itemsTotal: 260_000,
      shippingTotal: 25_000,
      grandTotal: 285_000,
      ...overrides,
    })
  }

  it('sends items to summary & checkout, keeps Idempotency-Key across retry, and never touches /v1/cart (AC2, AC6)', async () => {
    const idempotencyKeys: string[] = []
    const summaryBodies: unknown[] = []
    const checkoutBodies: unknown[] = []
    const cartCalls: string[] = []
    const onRedirect = vi.fn()
    let attempt = 0

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const req = input as Request
      const path = new URL(req.url, 'http://localhost').pathname
      if (path.startsWith('/v1/cart')) {
        cartCalls.push(`${req.method} ${path}`)
        return jsonResponse({ code: 'UNEXPECTED', message: 'Should not call cart' }, 500)
      }
      if (path === '/v1/users/me/addresses' && req.method === 'GET') {
        return jsonResponse({ data: [makeDefaultAddress()] })
      }
      if (path === '/v1/checkout/summary' && req.method === 'POST') {
        summaryBodies.push(await req.clone().json())
        return jsonResponse(makeDirectCheckoutSummary())
      }
      if (path === '/v1/checkout' && req.method === 'POST') {
        attempt += 1
        idempotencyKeys.push(req.headers.get('Idempotency-Key') ?? '')
        checkoutBodies.push(await req.clone().json())
        if (attempt === 1) {
          return jsonResponse(
            {
              code: 'SERVICE_UNAVAILABLE',
              message: 'Hệ thống bận, thử lại sau.',
              correlationId: 'corr-direct-503',
            },
            503,
          )
        }
        return jsonResponse(makeCheckoutResult(), 201)
      }
      return jsonResponse({ code: 'NOT_FOUND', message: 'Unhandled' }, 404)
    })

    const user = userEvent.setup()
    renderFeature(DIRECT_URL, { onRedirect })

    expect(await screen.findByText(/Chế độ Mua ngay/)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Quay lại sản phẩm' }).getAttribute('href')).toBe(
      `/products/${DIRECT_PRODUCT_ID}`,
    )
    expect(await screen.findByText('Áo thun Buy Now')).toBeTruthy()
    expect(summaryBodies[0]).toMatchObject({
      items: [{ variantId: DIRECT_VARIANT_ID, quantity: 2 }],
    })

    const placeOrderBtn = screen.getByRole('button', { name: 'Đặt hàng & Thanh toán' })
    await user.click(placeOrderBtn)
    await screen.findByText('Hệ thống bận, thử lại sau.')
    await user.click(placeOrderBtn)

    await waitFor(() => expect(onRedirect).toHaveBeenCalledWith('https://pay.mock.local/session/pay-1'))
    expect(idempotencyKeys).toHaveLength(2)
    expect(idempotencyKeys[0]).toMatch(/^[0-9a-f-]{36}$/i)
    expect(idempotencyKeys[1]).toBe(idempotencyKeys[0])
    expect(checkoutBodies[0]).toMatchObject({
      items: [{ variantId: DIRECT_VARIANT_ID, quantity: 2 }],
    })
    expect(cartCalls).toEqual([])
  })

  it('hides remove-from-cart action when shop is unserviceable in direct mode', async () => {
    const unserviceable = makeDirectCheckoutSummary({ canCheckout: false })
    unserviceable.packages![0]!.serviceable = false
    unserviceable.packages![0]!.shippingFee = 0
    unserviceable.packages![0]!.unserviceableReason = 'Không hỗ trợ giao vùng này.'

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const req = input as Request
      const path = new URL(req.url, 'http://localhost').pathname
      if (path === '/v1/users/me/addresses' && req.method === 'GET') {
        return jsonResponse({ data: [makeDefaultAddress()] })
      }
      if (path === '/v1/checkout/summary' && req.method === 'POST') {
        return jsonResponse(unserviceable)
      }
      return jsonResponse({ code: 'NOT_FOUND', message: 'Unhandled' }, 404)
    })

    renderFeature(DIRECT_URL)

    const pkg = await screen.findByRole('article', { name: /Thời Trang Tối Giản/ })
    expect(within(pkg).getByText('Không hỗ trợ giao vùng này.')).toBeTruthy()
    expect(within(pkg).queryByRole('button', { name: 'Bỏ sản phẩm của shop này' })).toBeNull()
    expect(within(pkg).getByRole('link', { name: 'Quay lại sản phẩm' }).getAttribute('href')).toBe(
      `/products/${DIRECT_PRODUCT_ID}`,
    )
  })

  it('opens InsufficientStockDialog with back-to-product button on 409 INSUFFICIENT_STOCK', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const req = input as Request
      const path = new URL(req.url, 'http://localhost').pathname
      if (path === '/v1/users/me/addresses' && req.method === 'GET') {
        return jsonResponse({ data: [makeDefaultAddress()] })
      }
      if (path === '/v1/checkout/summary' && req.method === 'POST') {
        return jsonResponse(makeDirectCheckoutSummary())
      }
      if (path === '/v1/checkout' && req.method === 'POST') {
        return jsonResponse(
          {
            code: 'INSUFFICIENT_STOCK',
            message: 'Sản phẩm không đủ tồn kho.',
            correlationId: 'corr-direct-409',
            details: [{ field: 'items[0].variantId', reason: 'Chỉ còn 1 sản phẩm khả dụng' }],
          },
          409,
        )
      }
      return jsonResponse({ code: 'NOT_FOUND', message: 'Unhandled' }, 404)
    })

    const user = userEvent.setup()
    renderFeature(DIRECT_URL)

    await screen.findByText('Áo thun Buy Now')
    await user.click(screen.getByRole('button', { name: 'Đặt hàng & Thanh toán' }))

    const modal = await screen.findByRole('dialog')
    expect(within(modal).getByText('Áo thun Buy Now')).toBeTruthy()
    await user.click(within(modal).getByRole('button', { name: 'Quay lại sản phẩm điều chỉnh' }))
    expect(await screen.findByText('Trang chi tiết sản phẩm')).toBeTruthy()
  })

  it('renders an invalid direct checkout card without calling /v1/checkout/summary', async () => {
    let summaryCalls = 0
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const req = input as Request
      const path = new URL(req.url, 'http://localhost').pathname
      if (path === '/v1/checkout/summary') summaryCalls += 1
      return jsonResponse({ code: 'NOT_FOUND', message: 'Unhandled' }, 404)
    })

    renderFeature('/checkout?mode=buy-now&variantId=invalid&quantity=0')

    expect(await screen.findByText('Thông tin mua ngay không hợp lệ')).toBeTruthy()
    expect(summaryCalls).toBe(0)
  })

  it('shows SKU vs unit counts and restores deleted cart item via Undo toast (REQ-QOL-012)', async () => {
    const initialCart = makeMultiShopCart()
    let restoredBody: unknown = null
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const req = input instanceof Request ? input : new Request(String(input), init)
      const path = new URL(req.url, 'http://localhost').pathname
      if (path === '/v1/cart' && req.method === 'GET') {
        return jsonResponse(initialCart)
      }
      if (path.startsWith('/v1/shops/')) {
        const sid = path.split('/').pop()!
        return jsonResponse(mockShopResponse(sid) ?? { shopId: sid, name: 'Shop' })
      }
      if (path.startsWith('/v1/cart/items/') && req.method === 'DELETE') {
        return jsonResponse({ ...initialCart, shopGroups: [], totalItemCount: 0, selectedItemsTotal: 0 })
      }
      if (path === '/v1/cart/items' && req.method === 'POST') {
        restoredBody = await req.json()
        return jsonResponse(initialCart)
      }
      return jsonResponse({ code: 'NOT_FOUND', message: 'Unhandled' }, 404)
    })

    const user = userEvent.setup()
    renderFeature('/cart')

    expect(await screen.findByText(/loại sản phẩm \(.* sản phẩm\) trong giỏ hàng đa nhà bán/)).toBeTruthy()
    const removeButtons = screen.getAllByRole('button', { name: /^Xóa .* khỏi giỏ hàng$/ })
    await user.click(removeButtons[0]!)

    const undoBtn = await screen.findByRole('button', { name: 'Hoàn tác' })
    await user.click(undoBtn)
    await waitFor(() => expect(restoredBody).toBeTruthy())
  })
})
