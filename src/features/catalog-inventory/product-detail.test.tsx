// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/env', () => ({
  env: { apiBaseUrl: 'http://api.test', demoMode: false, mediaBaseUrl: 'http://media.test/public-products' },
}))

import { clearAuthSession, setAuthSession } from '@/lib/auth/session'
import { env } from '@/lib/env'
import { ProductGallery } from './components/ProductGallery'
import { ProductDetailPage } from './pages/ProductDetailPage'
import {
  BLACK_M_ID,
  PRODUCT_ID,
  SHOP_ID,
  makeCartView,
  makeCategories,
  makeProduct,
  makeVariant,
} from './test-fixtures'
import { LocationProbe, errorResponse, jsonResponse, renderAt, requestOf, vndText } from './test-utils'

afterEach(() => {
  cleanup()
  clearAuthSession()
  vi.restoreAllMocks()
})

const PRODUCT_PATH = `/products/${PRODUCT_ID}`

const route = (
  <>
    <Route
      path="/products/:id"
      element={
        <>
          <ProductDetailPage />
          <LocationProbe />
        </>
      }
    />
    <Route path="/login" element={<LocationProbe />} />
    <Route path="/checkout" element={<LocationProbe />} />
  </>
)

function loginAs(roles: string[]) {
  setAuthSession({
    accessToken: 'jwt-test',
    refreshToken: 'rt-test',
    user: {
      userId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      email: 'buyer@soa.vn',
      fullName: 'Người Mua',
      phone: '0901234567',
      status: 'ACTIVE',
      roles,
      createdAt: '2026-01-01T00:00:00Z',
    },
  })
}

type MockOptions = {
  /** `null` = backend trả 404 cho sản phẩm. */
  product?: ReturnType<typeof makeProduct> | null
  addToCart?: Response
  /** Mô phỏng mất kết nối khi thêm vào giỏ (fetch ném lỗi). */
  addToCartThrows?: boolean
  reviews?: Response
  /** `null` = người bán chưa có gian hàng (403). */
  myShopId?: string | null
  addresses?: Response
  checkoutSummary?: Response | ((body: unknown) => Response | Promise<Response>)
  productGet?: (callCount: number) => Response | Promise<Response>
}

function mockBackend(options: MockOptions = {}) {
  const calls: ReturnType<typeof requestOf>[] = []
  let productGetCount = 0
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const req = requestOf(input, init)
    calls.push(req)
    const { pathname } = req.url
    if (pathname === '/v1/categories') return jsonResponse({ data: makeCategories() })
    if (pathname === `/v1/products/${PRODUCT_ID}` && req.method === 'GET') {
      productGetCount += 1
      if (options.productGet) return options.productGet(productGetCount)
      return options.product === null
        ? errorResponse(404, 'PRODUCT_NOT_FOUND', 'Sản phẩm không tồn tại.')
        : jsonResponse(options.product ?? makeProduct())
    }
    if (pathname === `/v1/products/${PRODUCT_ID}/reviews`) {
      return options.reviews ?? errorResponse(404, 'ROUTE_NOT_FOUND', 'Not found')
    }
    if (pathname === `/v1/shops/${SHOP_ID}`) {
      return jsonResponse({ shopId: SHOP_ID, name: 'SOA Basics Store', status: 'ACTIVE' })
    }
    if (pathname === '/v1/seller/shop') {
      return options.myShopId === null
        ? errorResponse(403, 'SHOP_NOT_ACTIVE', 'Người bán chưa có gian hàng ACTIVE.')
        : jsonResponse({ shopId: options.myShopId ?? SHOP_ID, name: 'SOA Basics Store', status: 'ACTIVE' })
    }
    if (pathname === '/v1/cart/items' && req.method === 'POST') {
      if (options.addToCartThrows) throw new TypeError('Failed to fetch')
      return options.addToCart ?? jsonResponse(makeCartView(1))
    }
    if (pathname === '/v1/users/me/addresses' && req.method === 'GET') {
      return options.addresses ?? errorResponse(404, 'NOT_FOUND', 'Not found')
    }
    if (pathname === '/v1/checkout/summary' && req.method === 'POST') {
      if (typeof options.checkoutSummary === 'function') {
        const body: unknown = JSON.parse(await req.bodyText)
        return options.checkoutSummary(body)
      }
      return options.checkoutSummary ?? errorResponse(404, 'NOT_FOUND', 'Not found')
    }
    return errorResponse(404, 'NOT_FOUND', 'Not found')
  })
  return calls
}

function addButton() {
  return screen.getByRole('button', { name: 'Thêm vào giỏ hàng' }) as HTMLButtonElement
}

function buyNowButton() {
  return screen.getByRole('button', { name: 'Mua ngay' }) as HTMLButtonElement
}

const DEFAULT_ADDRESS = {
  addressId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  userId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  receiver: 'Người Mua',
  phone: '0901234567',
  line: '01 Võ Văn Ngân',
  ward: 'Linh Chiểu',
  district: 'TP. Thủ Đức',
  province: 'TP. Hồ Chí Minh',
  isDefault: true,
  createdAt: '2026-11-20T00:00:00Z',
  updatedAt: '2026-11-20T00:00:00Z',
}

function makeDirectSummary(variantId = BLACK_M_ID, quantity = 2) {
  return {
    deliveryAddress: {
      contactName: DEFAULT_ADDRESS.receiver,
      phone: DEFAULT_ADDRESS.phone,
      line: DEFAULT_ADDRESS.line,
      ward: DEFAULT_ADDRESS.ward,
      district: DEFAULT_ADDRESS.district,
      province: DEFAULT_ADDRESS.province,
    },
    packages: [
      {
        shopId: SHOP_ID,
        shopName: 'SOA Basics Store',
        items: [
          {
            cartItemId: '00000000-0000-0000-0000-000000000000',
            productId: PRODUCT_ID,
            variantId,
            productName: 'Áo thun Cotton Compact',
            variantLabel: 'Đen / M',
            unitPrice: 130_000,
            quantity,
            weightGram: 200,
            lineTotal: 130_000 * quantity,
          },
        ],
        itemsAmount: 130_000 * quantity,
        shippingFee: 20_000,
        discountAmount: 0,
        totalAmount: 130_000 * quantity + 20_000,
        carrier: 'GHN',
        serviceable: true,
        isFallbackRate: false,
      },
    ],
    itemsTotal: 130_000 * quantity,
    shippingTotal: 20_000,
    grandTotal: 130_000 * quantity + 20_000,
    canCheckout: true,
    cacheHit: false,
    quoteExpiresAt: '2026-12-27T12:05:00Z',
  }
}

describe('ProductDetailPage (T3-06)', () => {
  it('shows both Buy Now and Add to Cart CTAs to a guest and redirects to login on Buy Now (REQ-QOL-006 AC1, AC3)', async () => {
    clearAuthSession()
    window.sessionStorage.clear()
    mockBackend()
    const user = userEvent.setup()
    renderAt(PRODUCT_PATH, route)

    expect(await screen.findByRole('heading', { level: 1, name: 'Áo thun Cotton Compact' })).toBeTruthy()
    // Tên gian hàng đến từ một query riêng (SVC-SEL) nên phải chờ nó trả về.
    expect(await screen.findByText('SOA Basics Store')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Xem gian hàng' }).getAttribute('href')).toBe(`/shops/${SHOP_ID}`)
    expect(screen.getByRole('link', { name: 'Thời trang' }).getAttribute('href')).toContain('/products?categoryId=')
    expect(document.querySelector('img[src^="http://media.test/public-products/"]')).toBeTruthy()

    const buyNow = buyNowButton()
    const addToCart = addButton()
    expect(buyNow.getAttribute('data-variant')).toBe('cta')
    expect(buyNow.className).toContain('h-11')
    expect(addToCart.getAttribute('data-variant')).toBe('outline')
    expect(addToCart.className).toContain('h-11')

    await user.click(buyNow)
    expect(await screen.findByTestId('location')).toMatchObject({
      textContent: `/login?redirect=${encodeURIComponent(PRODUCT_PATH)}`,
    })
  })

  it('requires every attribute, marks out-of-stock combinations and blocks adding them (FR-PRD-004 AC2)', async () => {
    loginAs(['BUYER'])
    mockBackend()
    const user = userEvent.setup()
    renderAt(PRODUCT_PATH, route)

    expect(await screen.findByRole('heading', { level: 1 })).toBeTruthy()
    expect(addButton().disabled).toBe(true)
    expect(screen.getByText('Vui lòng chọn đầy đủ phân loại sản phẩm.')).toBeTruthy()

    await user.selectOptions(screen.getByLabelText('Màu'), 'Trắng')
    await user.selectOptions(screen.getByLabelText('Cỡ'), 'L')
    expect(await screen.findByText('Hết hàng')).toBeTruthy()
    expect(addButton().disabled).toBe(true)

    await user.selectOptions(screen.getByLabelText('Cỡ'), 'M')
    expect(await screen.findByText('Còn 10 sản phẩm')).toBeTruthy()
    expect(addButton().disabled).toBe(false)
  })

  it('adds the chosen variant to the cart and updates the shared cart query (FR-CRT-001)', async () => {
    loginAs(['BUYER'])
    const calls = mockBackend()
    const user = userEvent.setup()
    const { queryClient } = renderAt(PRODUCT_PATH, route)
    await screen.findByRole('heading', { level: 1 })

    await user.selectOptions(screen.getByLabelText('Màu'), 'Đen')
    await user.click(screen.getByRole('button', { name: 'Tăng số lượng' }))
    await user.click(addButton())

    expect(await screen.findByText('Đã thêm 2 sản phẩm vào giỏ hàng.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Xem giỏ hàng' }).getAttribute('href')).toBe('/cart')
    const post = calls.find((call) => call.url.pathname === '/v1/cart/items' && call.method === 'POST')
    expect(post).toBeTruthy()
    expect(JSON.parse(await post!.bodyText)).toEqual({ variantId: BLACK_M_ID, quantity: 2 })
    expect(post!.headers.get('Authorization')).toBe('Bearer jwt-test')
    expect(queryClient.getQueryData(['cart'])).toMatchObject({ totalItemCount: 1 })
  })

  it('explains a stock overflow and lowers the quantity to what can still be added (FR-CRT-001 E1)', async () => {
    loginAs(['BUYER'])
    mockBackend({
      addToCart: errorResponse(
        409,
        'INSUFFICIENT_STOCK',
        'Số lượng yêu cầu vượt tồn kho khả dụng (khả dụng: 10, tối đa có thể thêm: 3).',
        [{ field: 'quantity', reason: 'Tối đa có thể thêm 3 sản phẩm' }],
      ),
    })
    const user = userEvent.setup()
    renderAt(PRODUCT_PATH, route)
    await screen.findByRole('heading', { level: 1 })

    await user.selectOptions(screen.getByLabelText('Màu'), 'Trắng')
    await user.selectOptions(screen.getByLabelText('Cỡ'), 'M')
    await user.click(screen.getByRole('button', { name: 'Tăng số lượng' }))
    await user.click(addButton())

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Số lượng yêu cầu vượt tồn kho khả dụng (khả dụng: 10, tối đa có thể thêm: 3).',
    )
    expect((screen.getByLabelText('Số lượng') as HTMLInputElement).value).toBe('3')
  })

  it('lets the shop owner preview a hidden product but not buy it (FR-PRD-004 A1, BR-SEL-05)', async () => {
    loginAs(['BUYER', 'SELLER'])
    mockBackend({ product: makeProduct({ status: 'HIDDEN' }) })
    renderAt(PRODUCT_PATH, route)

    expect(
      await screen.findByText('Chế độ xem trước của Nhà bán: sản phẩm này chưa hiển thị với người mua.'),
    ).toBeTruthy()
    expect(screen.getByText('Đã ẩn')).toBeTruthy()
    expect(await screen.findByText(/Bạn không thể mua sản phẩm của chính gian hàng mình/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Thêm vào giỏ hàng' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Mua ngay' })).toBeNull()
  })

  it('blocks an ACTIVE product of the own shop of the viewer with BR-SEL-05 notice and tooltip (AC4, E2)', async () => {
    loginAs(['BUYER', 'SELLER'])
    mockBackend()
    const user = userEvent.setup()
    renderAt(PRODUCT_PATH, route)

    expect(await screen.findByText(/Bạn không thể mua sản phẩm của chính gian hàng mình \(BR-SEL-05\)/)).toBeTruthy()
    expect(addButton().disabled).toBe(true)
    expect(buyNowButton().disabled).toBe(true)

    const tooltipTrigger = buyNowButton().parentElement!
    await user.hover(tooltipTrigger)
    expect(
      await screen.findByRole('tooltip', {
        name: 'Bạn không thể mua sản phẩm của chính gian hàng mình (BR-SEL-05)',
      }),
    ).toBeTruthy()
  })

  it('shows the product not-found page when the product is invisible to the buyer (FR-PRD-004 E1)', async () => {
    clearAuthSession()
    mockBackend({ product: null })
    renderAt(PRODUCT_PATH, route)

    expect(await screen.findByText('Sản phẩm không tồn tại hoặc đã ngừng kinh doanh')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Tìm sản phẩm khác' }).getAttribute('href')).toBe('/products')
  })

  it('keeps the product usable when the review service fails (NFR-REL-005)', async () => {
    clearAuthSession()
    const calls = mockBackend({ reviews: errorResponse(503, 'SERVICE_UNAVAILABLE', 'Unavailable') })
    renderAt(PRODUCT_PATH, route)

    expect(await screen.findByText('Tạm thời không thể tải danh sách đánh giá.')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1, name: 'Áo thun Cotton Compact' })).toBeTruthy()
    expect(calls.some((call) => call.url.pathname.endsWith('/reviews'))).toBe(true)
  })

  it('shows an empty note when the review service answers but the product has no reviews', async () => {
    clearAuthSession()
    mockBackend({ product: makeProduct({ ratingCount: 0, ratingAvg: 0 }), reviews: jsonResponse({ data: [] }) })
    renderAt(PRODUCT_PATH, route)

    expect(await screen.findByText('Chưa có đánh giá nào cho sản phẩm này.')).toBeTruthy()
  })

  it('offers a retry when the product cannot be loaded', async () => {
    clearAuthSession()
    let failing = true
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const req = requestOf(input, init)
      if (req.url.pathname === `/v1/products/${PRODUCT_ID}` && req.method === 'GET') {
        return failing
          ? errorResponse(503, 'SERVICE_UNAVAILABLE', 'Vui lòng thử lại sau')
          : jsonResponse(makeProduct())
      }
      return errorResponse(404, 'NOT_FOUND', 'Not found')
    })
    renderAt(PRODUCT_PATH, route)

    const retry = await screen.findByRole('button', { name: 'Thử tải lại khối này' })
    failing = false
    await userEvent.setup().click(retry)

    expect(await screen.findByRole('heading', { level: 1, name: 'Áo thun Cotton Compact' })).toBeTruthy()
  })

  it('reloads the product when it has just become unavailable (409 ITEM_UNAVAILABLE)', async () => {
    loginAs(['BUYER'])
    const calls = mockBackend({
      addToCart: errorResponse(409, 'ITEM_UNAVAILABLE', 'Sản phẩm không tồn tại hoặc ngừng kinh doanh.'),
    })
    const user = userEvent.setup()
    renderAt(PRODUCT_PATH, route)
    await screen.findByRole('heading', { level: 1 })
    const productLoads = () =>
      calls.filter((call) => call.url.pathname === `/v1/products/${PRODUCT_ID}` && call.method === 'GET')
        .length
    const loadsBefore = productLoads()

    await user.selectOptions(screen.getByLabelText('Màu'), 'Trắng')
    await user.selectOptions(screen.getByLabelText('Cỡ'), 'M')
    await user.click(addButton())

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Sản phẩm không tồn tại hoặc ngừng kinh doanh.',
    )
    await waitFor(() => expect(productLoads()).toBe(loadsBefore + 1))
  })

  it('shows the backend message for a suspended shop and keeps the page (409 SHOP_NOT_ACTIVE)', async () => {
    loginAs(['BUYER'])
    const calls = mockBackend({
      addToCart: errorResponse(409, 'SHOP_NOT_ACTIVE', 'Gian hàng hiện đang tạm ngưng hoặc bị khóa.'),
    })
    const user = userEvent.setup()
    renderAt(PRODUCT_PATH, route)
    await screen.findByRole('heading', { level: 1 })
    const productLoads = () =>
      calls.filter((call) => call.url.pathname === `/v1/products/${PRODUCT_ID}` && call.method === 'GET')
        .length
    const loadsBefore = productLoads()

    await user.selectOptions(screen.getByLabelText('Màu'), 'Trắng')
    await user.selectOptions(screen.getByLabelText('Cỡ'), 'M')
    await user.click(addButton())

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Gian hàng hiện đang tạm ngưng hoặc bị khóa.',
    )
    expect(productLoads()).toBe(loadsBefore)
    expect(screen.getByRole('heading', { level: 1, name: 'Áo thun Cotton Compact' })).toBeTruthy()
  })

  it('shows the backend message and the correlation id for a refused request (403)', async () => {
    loginAs(['BUYER'])
    mockBackend({
      addToCart: errorResponse(
        403,
        'SELF_PURCHASE_FORBIDDEN',
        'Bạn không thể mua sản phẩm của chính gian hàng mình.',
      ),
    })
    const user = userEvent.setup()
    renderAt(PRODUCT_PATH, route)
    await screen.findByRole('heading', { level: 1 })

    await user.selectOptions(screen.getByLabelText('Màu'), 'Đen')
    await user.click(addButton())

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('Bạn không thể mua sản phẩm của chính gian hàng mình.')
    expect(alert.textContent).toContain('corr-test-1')
  })

  it('keeps the chosen variant and quantity when the cart cannot be reached (network error)', async () => {
    loginAs(['BUYER'])
    mockBackend({ addToCartThrows: true })
    const user = userEvent.setup()
    renderAt(PRODUCT_PATH, route)
    await screen.findByRole('heading', { level: 1 })

    await user.selectOptions(screen.getByLabelText('Màu'), 'Đen')
    await user.click(screen.getByRole('button', { name: 'Tăng số lượng' }))
    await user.click(addButton())

    expect((await screen.findByRole('alert')).textContent).toContain('Không thể kết nối tới máy chủ')
    expect((screen.getByLabelText('Màu') as HTMLSelectElement).value).toBe('Đen')
    expect((screen.getByLabelText('Số lượng') as HTMLInputElement).value).toBe('2')
    expect(addButton().disabled).toBe(false)
  })

  it('lets a seller buy from another shop', async () => {
    loginAs(['BUYER', 'SELLER'])
    mockBackend({ myShopId: '99999999-9999-4999-8999-999999999999' })
    const user = userEvent.setup()
    renderAt(PRODUCT_PATH, route)
    await screen.findByRole('heading', { level: 1 })

    await user.selectOptions(screen.getByLabelText('Màu'), 'Đen')
    expect(await screen.findByText('Còn 4 sản phẩm')).toBeTruthy()
    expect(screen.queryByText('Bạn không thể mua sản phẩm của chính gian hàng mình.')).toBeNull()
    await waitFor(() => expect(addButton().disabled).toBe(false))
  })

  it('lets a seller who owns no shop buy normally', async () => {
    loginAs(['BUYER', 'SELLER'])
    mockBackend({ myShopId: null })
    const user = userEvent.setup()
    renderAt(PRODUCT_PATH, route)
    await screen.findByRole('heading', { level: 1 })

    await user.selectOptions(screen.getByLabelText('Màu'), 'Đen')
    expect(await screen.findByText('Còn 4 sản phẩm')).toBeTruthy()
    await waitFor(() => expect(addButton().disabled).toBe(false))
  })

  it('shows a fallback shop name when the shop cannot be loaded (D11)', async () => {
    clearAuthSession()
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const req = requestOf(input, init)
      if (req.url.pathname === `/v1/products/${PRODUCT_ID}` && req.method === 'GET') {
        return jsonResponse(makeProduct())
      }
      if (req.url.pathname === `/v1/shops/${SHOP_ID}`) {
        return errorResponse(404, 'SHOP_NOT_FOUND', 'Gian hàng không khả dụng.')
      }
      return errorResponse(404, 'NOT_FOUND', 'Not found')
    })
    renderAt(PRODUCT_PATH, route)

    expect(await screen.findByText(`Gian hàng #${SHOP_ID.slice(0, 8).toUpperCase()}`)).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1, name: 'Áo thun Cotton Compact' })).toBeTruthy()
  })

  it('lists variants by label when their attributes cannot be grouped (D6)', async () => {
    loginAs(['BUYER'])
    mockBackend({
      product: makeProduct({
        variants: [
          makeVariant({ attributes: {} }),
          makeVariant({
            variantId: BLACK_M_ID,
            sku: 'AO-THUN-DEN',
            attributes: { Màu: 'Đen' },
            price: 135_000,
          }),
        ],
      }),
    })
    const user = userEvent.setup()
    renderAt(PRODUCT_PATH, route)
    await screen.findByRole('heading', { level: 1 })

    const select = screen.getByLabelText('Phân loại sản phẩm') as HTMLSelectElement
    expect(addButton().disabled).toBe(true)
    await user.selectOptions(select, BLACK_M_ID)
    expect(addButton().disabled).toBe(false)
    expect(screen.getByText(vndText(135_000))).toBeTruthy()
  })

  it('lets the buyer clear the quantity field and type a new value', async () => {
    loginAs(['BUYER'])
    const calls = mockBackend()
    const user = userEvent.setup()
    renderAt(PRODUCT_PATH, route)
    await screen.findByRole('heading', { level: 1 })

    await user.selectOptions(screen.getByLabelText('Màu'), 'Đen')
    const input = screen.getByLabelText('Số lượng') as HTMLInputElement
    await user.type(input, '{selectall}{backspace}')
    expect(input.value).toBe('')
    await user.type(input, '3')
    expect(input.value).toBe('3')

    await user.click(addButton())
    await screen.findByText('Đã thêm 3 sản phẩm vào giỏ hàng.')
    const post = calls.find((call) => call.url.pathname === '/v1/cart/items' && call.method === 'POST')
    expect(JSON.parse(await post!.bodyText)).toEqual({ variantId: BLACK_M_ID, quantity: 3 })
  })
})

describe('ProductDetailPage Buy Now (REQ-QOL-006)', () => {
  it('saves guest selection before login redirect and restores it after returning logged in (A1)', async () => {
    clearAuthSession()
    window.sessionStorage.clear()
    mockBackend()
    const user = userEvent.setup()
    const first = renderAt(PRODUCT_PATH, route)
    await screen.findByRole('heading', { level: 1 })

    await user.selectOptions(screen.getByLabelText('Màu'), 'Đen')
    await user.click(screen.getByRole('button', { name: 'Tăng số lượng' }))
    await user.click(buyNowButton())

    expect(await screen.findByTestId('location')).toMatchObject({
      textContent: `/login?redirect=${encodeURIComponent(PRODUCT_PATH)}`,
    })
    first.unmount()

    loginAs(['BUYER'])
    renderAt(PRODUCT_PATH, route)
    await screen.findByRole('heading', { level: 1 })

    expect((screen.getByLabelText('Màu') as HTMLSelectElement).value).toBe('Đen')
    expect((screen.getByLabelText('Số lượng') as HTMLInputElement).value).toBe('2')
    await waitFor(() =>
      expect(window.sessionStorage.getItem(`soa.buyNowDraft.v1:${PRODUCT_ID}`)).toBeNull(),
    )
  })

  it('pre-validates via SVC-PRD and SVC-ORD, locks button while pending, and navigates to direct /checkout without touching cart (AC2)', async () => {
    loginAs(['BUYER'])
    let releaseSummary!: (res: Response) => void
    const calls = mockBackend({
      addresses: jsonResponse({ data: [DEFAULT_ADDRESS] }),
      checkoutSummary: () =>
        new Promise<Response>((resolve) => {
          releaseSummary = resolve
        }),
    })
    const user = userEvent.setup()
    renderAt(PRODUCT_PATH, route)
    await screen.findByRole('heading', { level: 1 })

    await user.selectOptions(screen.getByLabelText('Màu'), 'Đen')
    await user.click(screen.getByRole('button', { name: 'Tăng số lượng' }))
    await user.click(buyNowButton())

    const pendingBtn = await screen.findByRole('button', { name: 'Đang chuyển...' })
    expect((pendingBtn as HTMLButtonElement).disabled).toBe(true)
    expect(addButton().disabled).toBe(true)

    releaseSummary(jsonResponse(makeDirectSummary(BLACK_M_ID, 2)))

    await waitFor(() => {
      expect(screen.getByTestId('location').textContent).toBe(
        `/checkout?mode=buy-now&variantId=${BLACK_M_ID}&quantity=2&productId=${PRODUCT_ID}`,
      )
    })

    expect(calls.some((call) => call.url.pathname === '/v1/cart/items' && call.method === 'POST')).toBe(false)
    const summaryCall = calls.find((call) => call.url.pathname === '/v1/checkout/summary' && call.method === 'POST')
    expect(summaryCall).toBeTruthy()
    expect(JSON.parse(await summaryCall!.bodyText)).toMatchObject({
      addressId: DEFAULT_ADDRESS.addressId,
      items: [{ variantId: BLACK_M_ID, quantity: 2 }],
    })
  })

  it('warns without navigating when variant is not selected or quantity exceeds stock, and disables on out-of-stock (AC5, E1)', async () => {
    loginAs(['BUYER'])
    mockBackend()
    const user = userEvent.setup()
    renderAt(PRODUCT_PATH, route)
    await screen.findByRole('heading', { level: 1 })

    // No variant selected yet.
    await user.click(buyNowButton())
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Vui lòng chọn đầy đủ phân loại sản phẩm trước khi mua ngay.',
    )
    expect(screen.getByTestId('location').textContent).toBe(PRODUCT_PATH)

    // Out-of-stock variant disables Buy Now.
    await user.selectOptions(screen.getByLabelText('Màu'), 'Trắng')
    await user.selectOptions(screen.getByLabelText('Cỡ'), 'L')
    expect(await screen.findByText('Hết hàng')).toBeTruthy()
    expect(buyNowButton().disabled).toBe(true)

    // Over-stock typed quantity warns without navigating (select Cỡ=M first because Đen/L does not exist).
    await user.selectOptions(screen.getByLabelText('Cỡ'), 'M')
    await user.selectOptions(screen.getByLabelText('Màu'), 'Đen')
    const qtyInput = screen.getByLabelText('Số lượng') as HTMLInputElement
    await user.type(qtyInput, '{selectall}{backspace}99')
    await user.click(buyNowButton())
    expect((await screen.findByRole('alert')).textContent).toContain('chỉ còn 4 sản phẩm')
    expect(screen.getByTestId('location').textContent).toBe(PRODUCT_PATH)
  })

  it('keeps user on /products/:id and unlocks button when price changes, product stops selling, or SVC-ORD fails (E3)', async () => {
    loginAs(['BUYER'])
    const user = userEvent.setup()

    // 1. Price changed between load and click.
    mockBackend({
      productGet: (count) =>
        count === 1
          ? jsonResponse(makeProduct())
          : jsonResponse(
              makeProduct({
                variants: makeProduct().variants!.map((v) =>
                  v.variantId === BLACK_M_ID ? { ...v, price: 155_000 } : v,
                ),
              }),
            ),
    })
    const view1 = renderAt(PRODUCT_PATH, route)
    await screen.findByRole('heading', { level: 1 })
    await user.selectOptions(screen.getByLabelText('Màu'), 'Đen')
    await user.click(buyNowButton())

    expect((await screen.findByRole('alert')).textContent).toContain('Giá sản phẩm vừa thay đổi')
    expect(screen.getByTestId('location').textContent).toBe(PRODUCT_PATH)
    expect(buyNowButton().disabled).toBe(false)
    view1.unmount()

    // 2. SVC-ORD returns 503 with correlationId.
    mockBackend({
      addresses: jsonResponse({ data: [DEFAULT_ADDRESS] }),
      checkoutSummary: errorResponse(503, 'SERVICE_UNAVAILABLE', 'Dịch vụ đặt hàng tạm gián đoạn.'),
    })
    const view2 = renderAt(PRODUCT_PATH, route)
    await screen.findByRole('heading', { level: 1 })
    await user.selectOptions(screen.getByLabelText('Màu'), 'Đen')
    await user.click(buyNowButton())

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('Dịch vụ đặt hàng tạm gián đoạn.')
    expect(alert.textContent).toContain('corr-test-1')
    expect(screen.getByTestId('location').textContent).toBe(PRODUCT_PATH)
    expect(buyNowButton().disabled).toBe(false)
    view2.unmount()

    // 3. Product stopped selling (404 on re-fetch).
    mockBackend({
      productGet: (count) =>
        count === 1
          ? jsonResponse(makeProduct())
          : errorResponse(404, 'PRODUCT_NOT_FOUND', 'Sản phẩm không tồn tại.'),
    })
    renderAt(PRODUCT_PATH, route)
    await screen.findByRole('heading', { level: 1 })
    await user.selectOptions(screen.getByLabelText('Màu'), 'Đen')
    await user.click(buyNowButton())

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Sản phẩm hoặc phân loại này vừa ngừng kinh doanh.',
    )
    expect(screen.getByTestId('location').textContent).toBe(PRODUCT_PATH)
    expect(buyNowButton().disabled).toBe(false)
  })

  it('disables both CTAs for a logged-in non-BUYER account with a role hint', async () => {
    loginAs(['ADMINISTRATOR'])
    mockBackend()
    renderAt(PRODUCT_PATH, route)

    await screen.findByRole('heading', { level: 1 })
    expect(buyNowButton().disabled).toBe(true)
    expect(addButton().disabled).toBe(true)
    expect(screen.getByText('Tài khoản hiện tại không có quyền mua hàng (cần vai trò Người mua).')).toBeTruthy()
  })

  it('supports gallery lightbox keyboard nav, shop origin, floating add-to-cart toast, and guest stepper (REQ-QOL-011)', async () => {
    const user = userEvent.setup()
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const req = requestOf(input, init)
      const { pathname } = req.url
      if (pathname === '/v1/categories') return jsonResponse({ data: makeCategories() })
      if (pathname === `/v1/products/${PRODUCT_ID}` && req.method === 'GET') {
        return jsonResponse(
          makeProduct({
            images: [`products/${SHOP_ID}/img-1.png`, `products/${SHOP_ID}/img-2.png`],
          }),
        )
      }
      if (pathname === `/v1/shops/${SHOP_ID}`) {
        return jsonResponse({
          shopId: SHOP_ID,
          name: 'SOA Basics Store',
          pickupProvince: 'TP. Hồ Chí Minh',
          ratingAvg: 4.9,
          ratingCount: 5,
          createdAt: '2026-01-01T00:00:00Z',
        })
      }
      if (pathname === `/v1/products/${PRODUCT_ID}/reviews`) {
        return jsonResponse({ data: [], pagination: { page: 1, pageSize: 10, totalItems: 0, totalPages: 0 } })
      }
      if (pathname === '/v1/cart/items' && req.method === 'POST') {
        return jsonResponse(makeCartView(2))
      }
      return errorResponse(404, 'NOT_FOUND', 'Not found')
    })

    // Guest: can interact with variant + stepper before clicking CTA.
    const guestView = renderAt(PRODUCT_PATH, route)
    const productHeading = await screen.findByRole('heading', { level: 1 })
    expect(await screen.findByText(/Gửi từ: TP\. Hồ Chí Minh/)).toBeTruthy()

    await user.selectOptions(screen.getByLabelText('Màu'), 'Đen')
    const incBtn = screen.getByRole('button', { name: 'Tăng số lượng' })
    expect((incBtn as HTMLButtonElement).disabled).toBe(false)
    await user.click(incBtn)
    expect((screen.getByLabelText('Số lượng') as HTMLInputElement).value).toBe('2')

    // Gallery lightbox open, ArrowRight / ArrowLeft, Escape close.
    await user.click(screen.getByRole('button', { name: new RegExp(`Phóng to ảnh sản phẩm ${productHeading.textContent}`) }))
    expect(await screen.findByText('Ảnh 1 / 2')).toBeTruthy()
    await user.keyboard('{ArrowRight}')
    expect(await screen.findByText('Ảnh 2 / 2')).toBeTruthy()
    await user.keyboard('{ArrowLeft}')
    expect(await screen.findByText('Ảnh 1 / 2')).toBeTruthy()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    guestView.unmount()

    // Logged-in buyer: floating toast appears on addToCart success with View Cart link.
    loginAs(['BUYER'])
    renderAt(PRODUCT_PATH, route)
    await screen.findByRole('heading', { level: 1 })
    await user.selectOptions(screen.getByLabelText('Màu'), 'Đen')
    await user.click(addButton())

    const toastTitle = await screen.findByText(/Đã thêm 1 × .* vào giỏ hàng/)
    expect(toastTitle).toBeTruthy()
    const viewCartLinks = screen.getAllByRole('link', { name: 'Xem giỏ hàng' })
    expect(viewCartLinks.some((link) => link.getAttribute('href') === '/cart')).toBe(true)
  })

  it('resolves root-relative VITE_MEDIA_BASE_URL once without duplicating the /public-products prefix', async () => {
    const mockedEnv = env as unknown as { mediaBaseUrl: string }
    const previousBase = mockedEnv.mediaBaseUrl
    mockedEnv.mediaBaseUrl = '/public-products'
    try {
      mockBackend({
        product: makeProduct({
          images: [`products/${SHOP_ID}/img-1.png`, `/public-products/products/${SHOP_ID}/img-2.png`],
        }),
      })
      renderAt(PRODUCT_PATH, route)
      expect(await screen.findByRole('heading', { level: 1 })).toBeTruthy()
      const imgs = Array.from(document.querySelectorAll('img')).map((img) => img.getAttribute('src') ?? '')
      expect(imgs.some((src) => src === `/public-products/products/${SHOP_ID}/img-1.png`)).toBe(true)
      expect(imgs.some((src) => src === `/public-products/products/${SHOP_ID}/img-2.png`)).toBe(true)
      expect(imgs.some((src) => src.includes('/public-products/public-products/'))).toBe(false)
    } finally {
      mockedEnv.mediaBaseUrl = previousBase
    }
  })

  it('resets ProductGallery activeIndex to 0 when switching to another product image list', async () => {
    const user = userEvent.setup()
    const { rerender } = render(
      <ProductGallery images={['products/s1/a1.png', 'products/s1/a2.png']} productName="Sản phẩm A" />,
    )
    const thumbs = screen.getAllByRole('button', { name: /Xem ảnh/ })
    await user.click(thumbs[1]!)
    expect(thumbs[1]!.getAttribute('aria-pressed')).toBe('true')

    // Re-render gallery directly with a different product's image list.
    rerender(<ProductGallery images={['products/s2/b1.png', 'products/s2/b2.png']} productName="Sản phẩm B" />)
    const nextThumbs = screen.getAllByRole('button', { name: /Xem ảnh/ })
    expect(nextThumbs[0]!.getAttribute('aria-pressed')).toBe('true')
    expect(nextThumbs[1]!.getAttribute('aria-pressed')).toBe('false')
  })
})
