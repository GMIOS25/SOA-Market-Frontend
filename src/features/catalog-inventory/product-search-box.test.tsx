// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, useNavigate } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/env', () => ({
  env: { apiBaseUrl: 'http://api.test', demoMode: false, mediaBaseUrl: 'http://media.test/public-products' },
}))

import { BuyerLayout } from '@/layouts/BuyerLayout'
import { ProductSearchBox } from './components/ProductSearchBox'
import { addSearchHistory, getSearchHistory, SEARCH_HISTORY_STORAGE_KEY } from './search-history'
import { FIRST_IMAGE_REF, makeProductSummary, makeSearchPage, PRODUCT_ID } from './test-fixtures'
import { errorResponse, jsonResponse, LocationProbe, renderAt, vndText } from './test-utils'

const SECOND_PRODUCT_ID = '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5c'

type RecordedCall = {
  url: URL
  signal: AbortSignal | undefined
}

function mockProductsApi(
  responder: (url: URL, signal: AbortSignal | undefined) => Response | Promise<Response>,
) {
  const calls: RecordedCall[] = []
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const req = input instanceof Request ? input : null
    const url = req ? new URL(req.url) : new URL(String(input), 'http://api.test')
    const signal = req ? req.signal : (init?.signal ?? undefined)
    if (url.pathname === '/v1/products') {
      calls.push({ url, signal })
      return responder(url, signal)
    }
    return errorResponse(404, 'NOT_FOUND', 'Not found')
  })
  return calls
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function renderSearchBox(initialPath = '/') {
  return renderAt(
    initialPath,
    <>
      <Route
        path="/"
        element={
          <div>
            <ProductSearchBox />
            <button type="button">Ngoài thanh tìm kiếm</button>
            <LocationProbe />
          </div>
        }
      />
      <Route
        path="/products"
        element={
          <div>
            <ProductSearchBox />
            <p>Trang danh sách sản phẩm</p>
            <LocationProbe />
          </div>
        }
      />
      <Route
        path="/products/:id"
        element={
          <div>
            <ProductSearchBox />
            <p>Trang chi tiết sản phẩm</p>
            <LocationProbe />
          </div>
        }
      />
    </>,
  )
}

function ClearProductsButton() {
  const navigate = useNavigate()
  return (
    <button type="button" onClick={() => navigate('/products')}>
      Xóa từ khóa test
    </button>
  )
}

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('ProductSearchBox (REQ-QOL-004)', () => {
  it('does not show an empty dropdown when focusing an empty box with no history (A2)', async () => {
    const calls = mockProductsApi(() => jsonResponse(makeSearchPage([])))
    const user = userEvent.setup()
    renderSearchBox('/')

    const input = screen.getByRole('combobox', { name: 'Tìm kiếm sản phẩm' })
    await user.click(input)

    expect(input.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByRole('grid')).toBeNull()
    expect(screen.queryByRole('listbox')).toBeNull()
    expect(calls).toHaveLength(0)
  })

  it('shows deduped recent history (max 10, newest first) on empty focus and searches on click (AC1)', async () => {
    for (let i = 1; i <= 12; i += 1) {
      addSearchHistory(`Từ khóa ${i}`)
    }
    addSearchHistory('  từ khóa 10  ')
    const user = userEvent.setup()
    renderSearchBox('/')

    const input = screen.getByRole('combobox', { name: 'Tìm kiếm sản phẩm' })
    await user.click(input)

    const grid = await screen.findByRole('grid', { name: 'Lịch sử tìm kiếm gần đây' })
    const rows = within(grid).getAllByRole('row')
    expect(rows).toHaveLength(10)
    expect(rows[0]?.textContent).toContain('từ khóa 10')
    expect(rows[1]?.textContent).toContain('Từ khóa 12')

    await user.click(within(rows[1]!).getByRole('button', { name: 'Từ khóa 12' }))
    await waitFor(() =>
      expect(screen.getByTestId('location').textContent).toBe(`/products?q=${encodeURIComponent('Từ khóa 12')}`),
    )
    expect(getSearchHistory()[0]).toBe('Từ khóa 12')
  })

  it('deletes a single item and clears all history persistently across remount (AC2)', async () => {
    addSearchHistory('Áo thun')
    addSearchHistory('Quần kaki')
    const user = userEvent.setup()
    const view = renderSearchBox('/')

    await user.click(screen.getByRole('combobox', { name: 'Tìm kiếm sản phẩm' }))
    await user.click(screen.getByRole('button', { name: 'Xóa "Quần kaki" khỏi lịch sử tìm kiếm' }))

    expect(screen.queryByRole('button', { name: 'Quần kaki' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Áo thun' })).toBeTruthy()
    expect(JSON.parse(localStorage.getItem(SEARCH_HISTORY_STORAGE_KEY) ?? '[]')).toEqual(['Áo thun'])

    view.unmount()
    renderSearchBox('/')
    await user.click(screen.getByRole('combobox', { name: 'Tìm kiếm sản phẩm' }))
    expect(screen.queryByRole('button', { name: 'Quần kaki' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Áo thun' })).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Xóa tất cả lịch sử' }))
    expect(localStorage.getItem(SEARCH_HISTORY_STORAGE_KEY)).toBeNull()
    expect(screen.queryByRole('grid')).toBeNull()
  })

  it('debounces valid input, renders thumbnail, highlighted name, VND prices, and navigates to product or all results (AC3)', async () => {
    const calls = mockProductsApi(() =>
      jsonResponse(
        makeSearchPage([
          makeProductSummary({
            productId: PRODUCT_ID,
            name: 'Áo thun Cotton Compact',
            images: [FIRST_IMAGE_REF],
            minPrice: 120_000,
            maxPrice: 150_000,
          }),
          makeProductSummary({
            productId: SECOND_PRODUCT_ID,
            name: 'Áo thun Oversize',
            images: [],
            minPrice: 199_000,
            maxPrice: 199_000,
          }),
        ]),
      ),
    )
    const user = userEvent.setup()
    renderSearchBox('/')

    const input = screen.getByRole('combobox', { name: 'Tìm kiếm sản phẩm' })
    await user.type(input, 'áo thun')
    expect(calls).toHaveLength(0)

    const listbox = await screen.findByRole('listbox', { name: 'Gợi ý sản phẩm' })
    await waitFor(() => expect(calls).toHaveLength(1))
    expect(calls[0]!.url.searchParams.get('q')).toBe('áo thun')
    expect(calls[0]!.url.searchParams.get('page')).toBe('1')
    expect(calls[0]!.url.searchParams.get('pageSize')).toBe('5')

    const options = await within(listbox).findAllByRole('option')
    expect(options).toHaveLength(3)

    const first = options[0]!
    expect(first.querySelector('img')?.getAttribute('src')).toBe(`http://media.test/public-products/${FIRST_IMAGE_REF}`)
    expect(Array.from(first.querySelectorAll('mark')).map((node) => node.textContent)).toEqual(['Áo', 'thun'])
    expect(first.textContent?.replace(/\s/g, ' ')).toContain(`${vndText(120_000)} – ${vndText(150_000)}`)

    const second = options[1]!
    expect(second.querySelector('img')?.getAttribute('src')).toBe('/images/products/fashion.svg')
    expect(second.querySelector('img')?.getAttribute('data-product-image-fallback')).toBe('fashion')
    expect(second.textContent?.replace(/\s/g, ' ')).toContain(vndText(199_000))

    expect(options[2]!.textContent).toContain('Xem tất cả kết quả cho "áo thun"')

    await user.click(first)
    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe(`/products/${PRODUCT_ID}`))
    expect(getSearchHistory()).toEqual(['áo thun'])
  })

  it('aborts in-flight suggestion requests and ignores stale responses (AC3 race condition)', async () => {
    const firstPending = deferred<Response>()
    const secondPending = deferred<Response>()
    const calls = mockProductsApi((url) => {
      const q = url.searchParams.get('q')
      if (q === 'áo') return firstPending.promise
      if (q === 'áo thun') return secondPending.promise
      return jsonResponse(makeSearchPage([]))
    })
    const user = userEvent.setup()
    renderSearchBox('/')

    const input = screen.getByRole('combobox', { name: 'Tìm kiếm sản phẩm' })
    await user.type(input, 'áo')
    await waitFor(() => expect(calls).toHaveLength(1))
    expect(calls[0]!.url.searchParams.get('q')).toBe('áo')

    await user.type(input, ' thun')
    await waitFor(() => expect(calls).toHaveLength(2))
    expect(calls[0]!.signal?.aborted).toBe(true)
    expect(calls[1]!.url.searchParams.get('q')).toBe('áo thun')

    secondPending.resolve(
      jsonResponse(
        makeSearchPage([
          makeProductSummary({ productId: PRODUCT_ID, name: 'Áo thun Cotton Compact' }),
        ]),
      ),
    )
    expect(await screen.findByText(/Cotton Compact/)).toBeTruthy()

    firstPending.resolve(
      jsonResponse(
        makeSearchPage([
          makeProductSummary({ productId: SECOND_PRODUCT_ID, name: 'Áo khoác gió cũ' }),
        ]),
      ),
    )
    await new Promise((resolve) => setTimeout(resolve, 30))
    expect(screen.getByText(/Cotton Compact/)).toBeTruthy()
    expect(screen.queryByText(/Áo khoác gió cũ/)).toBeNull()
  })

  it('does not call API or show error alert for punctuation-only input (E1, AC4)', async () => {
    const calls = mockProductsApi(() => jsonResponse(makeSearchPage([])))
    const user = userEvent.setup()
    renderSearchBox('/')

    const input = screen.getByRole('combobox', { name: 'Tìm kiếm sản phẩm' })
    await user.type(input, '!!!')
    await new Promise((resolve) => setTimeout(resolve, 360))

    expect(calls).toHaveLength(0)
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('clamps queries longer than 100 characters before calling API (E2)', async () => {
    const calls = mockProductsApi(() => jsonResponse(makeSearchPage([])))
    renderSearchBox('/')

    const input = screen.getByRole('combobox', { name: 'Tìm kiếm sản phẩm' }) as HTMLInputElement
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: 'a'.repeat(120) } })

    expect(input.value).toHaveLength(100)
    await waitFor(() => expect(calls).toHaveLength(1))
    expect(calls[0]!.url.searchParams.get('q')).toHaveLength(100)
  })

  it('shows empty suggestion message and lets user press Enter or click view all (E3)', async () => {
    mockProductsApi(() => jsonResponse(makeSearchPage([])))
    const user = userEvent.setup()
    renderSearchBox('/')

    const input = screen.getByRole('combobox', { name: 'Tìm kiếm sản phẩm' })
    await user.type(input, 'khongcotrongkho')

    expect(await screen.findByText('Không tìm thấy sản phẩm gợi ý cho "khongcotrongkho"')).toBeTruthy()
    await user.click(screen.getByRole('option', { name: 'Xem tất cả kết quả cho "khongcotrongkho"' }))
    await waitFor(() =>
      expect(screen.getByTestId('location').textContent).toBe('/products?q=khongcotrongkho'),
    )
    expect(getSearchHistory()).toEqual(['khongcotrongkho'])
  })

  it('supports ArrowDown, ArrowUp, Enter, Escape, and outside click in history and suggestions (A1, AC5)', async () => {
    mockProductsApi(() =>
      jsonResponse(
        makeSearchPage([
          makeProductSummary({ productId: PRODUCT_ID, name: 'Áo thun A' }),
          makeProductSummary({ productId: SECOND_PRODUCT_ID, name: 'Áo thun B' }),
        ]),
      ),
    )
    addSearchHistory('Giày chạy bộ')
    addSearchHistory('Balo laptop')
    const user = userEvent.setup()
    renderSearchBox('/')

    const input = screen.getByRole('combobox', { name: 'Tìm kiếm sản phẩm' }) as HTMLInputElement
    await user.click(input)
    await screen.findByRole('grid')

    await user.keyboard('{ArrowDown}{ArrowDown}{ArrowUp}')
    const historyRows = screen.getAllByRole('row')
    expect(historyRows[0]?.getAttribute('aria-selected')).toBe('true')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('grid')).toBeNull()

    await user.click(input)
    await screen.findByRole('grid')
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Ngoài thanh tìm kiếm' }))
    expect(screen.queryByRole('grid')).toBeNull()

    await user.type(input, 'áo thun')
    const listbox = await screen.findByRole('listbox')
    await waitFor(() => expect(within(listbox).getAllByRole('option')).toHaveLength(3))

    await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}{ArrowUp}')
    const options = within(listbox).getAllByRole('option')
    expect(options[1]?.getAttribute('aria-selected')).toBe('true')
    expect(input.getAttribute('aria-activedescendant')).toBe(options[1]?.id)

    await user.keyboard('{Enter}')
    await waitFor(() =>
      expect(screen.getByTestId('location').textContent).toBe(`/products/${SECOND_PRODUCT_ID}`),
    )
    expect(getSearchHistory()[0]).toBe('áo thun')
  })

  it('keeps typing and Enter submit working when API returns 503 (E4, AC6)', async () => {
    mockProductsApi(() => errorResponse(503, 'SERVICE_UNAVAILABLE', 'Database busy'))
    const user = userEvent.setup()
    renderSearchBox('/')

    const input = screen.getByRole('combobox', { name: 'Tìm kiếm sản phẩm' })
    await user.type(input, 'tai nghe')

    expect(await screen.findByText('Tạm thời không tải được gợi ý')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()

    await user.keyboard('{Enter}')
    await waitFor(() =>
      expect(screen.getByTestId('location').textContent).toBe(`/products?q=${encodeURIComponent('tai nghe')}`),
    )
    expect(getSearchHistory()).toEqual(['tai nghe'])
  })

  it('syncs input value with URL q parameter inside BuyerLayout', async () => {
    mockProductsApi(() => jsonResponse(makeSearchPage([])))
    const user = userEvent.setup()
    renderAt(
      '/products?q=áo',
      <Route element={<BuyerLayout />}>
        <Route
          path="/products"
          element={
            <>
              <ClearProductsButton />
              <LocationProbe />
            </>
          }
        />
      </Route>,
    )

    const input = screen.getByRole('combobox', { name: 'Tìm kiếm sản phẩm' }) as HTMLInputElement
    expect(input.value).toBe('áo')

    await user.click(screen.getByRole('button', { name: 'Xóa từ khóa test' }))
    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/products'))
    expect(input.value).toBe('')
  })
})
