// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/env', () => ({
  env: { apiBaseUrl: 'http://api.test', demoMode: false, mediaBaseUrl: 'http://media.test/public-products' },
}))

import type { Category } from './api'
import { CategoryFilterTree, CategoryShowcase } from './components/CategoryTree'
import { ProductCard } from './components/ProductCard'
import { RatingStars } from './components/RatingStars'
import { SearchFilterPanel } from './components/SearchFilterPanel'
import { DEFAULT_SEARCH, PRICE_SLIDER_DEBOUNCE_MS, PRICE_SLIDER_MAX } from './storefront-helpers'
import {
  CATEGORY_LEAF_ID,
  CATEGORY_ROOT_ID,
  FIRST_IMAGE_REF,
  PRODUCT_ID,
  makeCategories,
  makeProductSummary,
} from './test-fixtures'
import { formatVnd } from '@/lib/format'
import { renderWithProviders, vndText } from './test-utils'

afterEach(cleanup)

function renderPanel(value: Partial<typeof DEFAULT_SEARCH> = {}) {
  const onChange = vi.fn()
  const onApplied = vi.fn()
  renderWithProviders(
    <SearchFilterPanel
      categories={makeCategories()}
      value={{ ...DEFAULT_SEARCH, ...value }}
      onChange={onChange}
      onApplied={onApplied}
    />,
  )
  return { onChange, onApplied }
}

/** Giả lập kích thước thanh trượt 1000px để ánh xạ clientX (0..1000) sang giá (0..5.000.000). */
function mockSliderRect(width = 1000) {
  const sliderRoot = document.querySelector('[data-slot="slider"]') as HTMLElement
  vi.spyOn(sliderRoot, 'getBoundingClientRect').mockReturnValue({
    x: 0,
    y: 0,
    left: 0,
    right: width,
    top: 0,
    bottom: 20,
    width,
    height: 20,
    toJSON: () => ({}),
  })
  return sliderRoot
}

function dragThumb(thumb: HTMLElement, fromX: number, moveXs: number[], endX = moveXs.at(-1) ?? fromX) {
  fireEvent.pointerDown(thumb, { pointerId: 1, clientX: fromX, button: 0 })
  for (const x of moveXs) {
    fireEvent.pointerMove(thumb, { pointerId: 1, clientX: x })
  }
  fireEvent.pointerUp(thumb, { pointerId: 1, clientX: endX })
}

describe('ProductCard', () => {
  it('renders name, price range, rating, sold count and the product link (Brief §4.1)', () => {
    const { container } = renderWithProviders(
      <ul>
        <ProductCard product={makeProductSummary()} />
      </ul>,
    )
    expect(screen.getByRole('link').getAttribute('href')).toBe(`/products/${PRODUCT_ID}`)
    expect(screen.getByRole('heading', { name: 'Áo thun Cotton Compact' })).toBeTruthy()
    expect(screen.getByText(`${vndText(120_000)} – ${vndText(150_000)}`)).toBeTruthy()
    expect(screen.getByRole('img', { name: '4,8 trên 5 từ 124 đánh giá' })).toBeTruthy()
    expect(screen.getByText('Đã bán 321')).toBeTruthy()
    const image = container.querySelector('img')
    expect(image?.getAttribute('src')).toBe(`http://media.test/public-products/${FIRST_IMAGE_REF}`)
    expect(image?.getAttribute('alt')).toBe('Áo thun Cotton Compact')
  })

  it('shows a single price, the out-of-stock label and a category default image when there is no image', () => {
    const { container } = renderWithProviders(
      <ul>
        <ProductCard
          product={makeProductSummary({
            images: null,
            minPrice: 99_000,
            maxPrice: 99_000,
            inStock: false,
            ratingCount: 0,
            soldCount: 0,
          })}
        />
      </ul>,
    )
    expect(screen.getByText(vndText(99_000))).toBeTruthy()
    expect(screen.getByText('Hết hàng')).toBeTruthy()
    expect(screen.getByText('Chưa có đánh giá')).toBeTruthy()
    expect(screen.queryByText(/Đã bán/)).toBeNull()
    const image = container.querySelector('img')
    expect(image?.getAttribute('src')).toBe('/images/products/fashion.svg')
    expect(image?.getAttribute('data-product-image-fallback')).toBe('fashion')
  })

  it('falls back to the category default image when the product image fails to load', () => {
    const { container } = renderWithProviders(
      <ul>
        <ProductCard product={makeProductSummary()} />
      </ul>,
    )
    const image = container.querySelector('img') as HTMLImageElement
    expect(image.getAttribute('src')).toBe(`http://media.test/public-products/${FIRST_IMAGE_REF}`)
    fireEvent.error(image)
    expect(image.getAttribute('src')).toBe('/images/products/fashion.svg')
    expect(image.getAttribute('data-product-image-fallback')).toBe('fashion')
  })
})

describe('RatingStars', () => {
  it('describes the rating for screen readers', () => {
    renderWithProviders(<RatingStars average={4.8} count={124} />)
    expect(screen.getByRole('img', { name: '4,8 trên 5 từ 124 đánh giá' })).toBeTruthy()
  })
})

describe('categories', () => {
  it('links every category of the home showcase to the search page', () => {
    renderWithProviders(<CategoryShowcase categories={makeCategories()} />)
    expect(screen.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
      `/products?categoryId=${CATEGORY_ROOT_ID}`,
      `/products?categoryId=${CATEGORY_LEAF_ID}`,
      '/products?categoryId=77777777-7777-4777-8777-777777777777',
      '/products?categoryId=88888888-8888-4888-8888-888888888888',
    ])
  })

  it('renders standardized decorative icons (48x48, aria-hidden) for visible root categories (REQ-QOL-005)', () => {
    renderWithProviders(<CategoryShowcase categories={makeCategories()} />)
    const fashionLink = screen.getByRole('link', { name: 'Thời trang' })
    const electronicsLink = screen.getByRole('link', { name: 'Điện tử' })

    for (const [link, expectedKey] of [
      [fashionLink, 'fashion'],
      [electronicsLink, 'electronics'],
    ] as const) {
      const badge = link.querySelector('[data-category-icon]')
      expect(badge?.getAttribute('data-category-icon')).toBe(expectedKey)
      expect(badge?.getAttribute('aria-hidden')).toBe('true')
      expect(badge?.className).toContain('size-12')
      const svg = badge?.querySelector('svg')
      expect(svg).toBeTruthy()
      expect(svg?.getAttribute('aria-hidden')).toBe('true')
    }
  })

  it('supports fallback icon (E1), API icon override (A1), line-clamp-2 (E2), and hides HIDDEN categories', () => {
    const customId = '99999999-9999-4999-8999-999999999999'
    const apiIconId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
    const longNameId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
    const hiddenRootId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
    const hiddenChildId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'
    const longName = 'Danh mục tổng hợp hàng thủ công mỹ nghệ truyền thống đặc biệt rất dài'

    const categories = [
      {
        categoryId: customId,
        name: 'Nhóm hàng mới tạo',
        level: 1,
        status: 'VISIBLE',
        sortOrder: 1,
        children: [
          {
            categoryId: hiddenChildId,
            name: 'Nhánh đang ẩn',
            level: 2,
            status: 'HIDDEN',
            sortOrder: 1,
            parentId: customId,
            children: [],
          },
        ],
      },
      {
        categoryId: apiIconId,
        name: 'Thời trang',
        icon: 'book-open',
        level: 1,
        status: 'VISIBLE',
        sortOrder: 2,
        children: [],
      } as Category,
      {
        categoryId: longNameId,
        name: longName,
        level: 1,
        status: 'VISIBLE',
        sortOrder: 3,
        children: [],
      },
      {
        categoryId: hiddenRootId,
        name: 'Danh mục đã ẩn',
        level: 1,
        status: 'HIDDEN',
        sortOrder: 4,
        children: [],
      },
    ]

    renderWithProviders(<CategoryShowcase categories={categories} />)

    const customLink = screen.getByRole('link', { name: 'Nhóm hàng mới tạo' })
    expect(customLink.getAttribute('href')).toBe(`/products?categoryId=${customId}`)
    expect(customLink.querySelector('[data-category-icon]')?.getAttribute('data-category-icon')).toBe('fallback')
    expect(customLink.querySelector('svg[aria-hidden="true"]')).toBeTruthy()

    const apiIconLink = screen.getByRole('link', { name: 'Thời trang' })
    expect(apiIconLink.querySelector('[data-category-icon]')?.getAttribute('data-category-icon')).toBe('books')

    const longLink = screen.getByRole('link', { name: longName })
    expect(longLink.querySelector('.line-clamp-2')?.textContent).toBe(longName)

    expect(screen.queryByRole('link', { name: 'Danh mục đã ẩn' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Nhánh đang ẩn' })).toBeNull()
  })

  it('BUG-018: sizes the showcase grid to the number of root categories so no column is left empty', () => {
    const { container } = renderWithProviders(<CategoryShowcase categories={makeCategories()} />)
    const list = container.querySelector('ul') as HTMLUListElement

    expect(list.style.getPropertyValue('--cat-cols')).toBe('2')
    expect(list.className).toContain('grid-cols-[repeat(var(--cat-cols),minmax(0,1fr))]')

    cleanup()
    const base = makeCategories()
    const many: Category[] = Array.from({ length: 8 }, (_, index) => ({
      ...base[index % base.length]!,
      categoryId: `c-${index}`,
      name: `Danh mục ${index}`,
      children: null,
    }))
    const { container: wide } = renderWithProviders(<CategoryShowcase categories={many} />)

    expect((wide.querySelector('ul') as HTMLUListElement).style.getPropertyValue('--cat-cols')).toBe('5')
  })

  it('selects a root category and expands its children on demand', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    renderWithProviders(
      <CategoryFilterTree categories={makeCategories()} selectedId="" onSelect={onSelect} />,
    )
    expect(screen.queryByRole('button', { name: 'Áo' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Mở rộng danh mục Thời trang' }))
    await user.click(screen.getByRole('button', { name: 'Áo' }))
    expect(onSelect).toHaveBeenLastCalledWith(CATEGORY_LEAF_ID)
    // Chọn danh mục cấp 1 (đã gồm cả danh mục con theo hợp đồng BE).
    await user.click(screen.getByRole('button', { name: 'Thời trang' }))
    expect(onSelect).toHaveBeenLastCalledWith(CATEGORY_ROOT_ID)
    await user.click(screen.getByRole('button', { name: 'Tất cả danh mục' }))
    expect(onSelect).toHaveBeenLastCalledWith('')
  })

  it('expands the branch of the selected category by default', () => {
    renderWithProviders(
      <CategoryFilterTree categories={makeCategories()} selectedId={CATEGORY_LEAF_ID} onSelect={vi.fn()} />,
    )
    expect(screen.getByRole('button', { name: 'Áo' }).getAttribute('aria-pressed')).toBe('true')
  })
})

describe('SearchFilterPanel', () => {
  it('applies a valid price range and goes back to the first page', async () => {
    const user = userEvent.setup()
    const { onChange, onApplied } = renderPanel()
    await user.type(screen.getByLabelText('Giá từ'), '100000')
    await user.type(screen.getByLabelText('Giá đến'), '500000')
    await user.click(screen.getByRole('button', { name: 'Áp dụng khoảng giá' }))
    expect(onChange).toHaveBeenCalledWith({ minPrice: '100000', maxPrice: '500000', page: 1 })
    expect(onApplied).toHaveBeenCalledTimes(1)
  })

  it('reports an inverted price range in place and sends nothing (FR-PRD-006 E1)', async () => {
    const user = userEvent.setup()
    const { onChange } = renderPanel()
    await user.type(screen.getByLabelText('Giá từ'), '1.000.000')
    await user.type(screen.getByLabelText('Giá đến'), '100000')
    await user.click(screen.getByRole('button', { name: 'Áp dụng khoảng giá' }))
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Giá tối thiểu không được lớn hơn giá tối đa.',
    )
    expect(onChange).not.toHaveBeenCalled()
  })

  it('changes rating and stock filters immediately and clears everything on request', async () => {
    const user = userEvent.setup()
    const { onChange } = renderPanel({ categoryId: CATEGORY_ROOT_ID })
    await user.click(screen.getByLabelText('Từ 4 sao'))
    expect(onChange).toHaveBeenLastCalledWith({ minRating: '4', page: 1 })
    await user.click(screen.getByLabelText('Chỉ hiện sản phẩm còn hàng'))
    expect(onChange).toHaveBeenLastCalledWith({ inStock: true, page: 1 })
    await user.click(screen.getByRole('button', { name: 'Xóa tất cả bộ lọc' }))
    expect(onChange).toHaveBeenLastCalledWith({
      categoryId: '',
      minPrice: '',
      maxPrice: '',
      minRating: '',
      inStock: false,
      page: 1,
    })
  })

  it('renders accessible dual-thumb price sliders with VND readout (REQ-QOL-003 AC5)', () => {
    renderPanel()
    const minThumb = screen.getByRole('slider', { name: 'Giá tối thiểu' })
    const maxThumb = screen.getByRole('slider', { name: 'Giá tối đa' })
    expect(minThumb.getAttribute('aria-valuemin')).toBe('0')
    expect(minThumb.getAttribute('aria-valuemax')).toBe(String(PRICE_SLIDER_MAX))
    expect(minThumb.getAttribute('aria-valuenow')).toBe('0')
    expect(maxThumb.getAttribute('aria-valuemin')).toBe('0')
    expect(maxThumb.getAttribute('aria-valuemax')).toBe(String(PRICE_SLIDER_MAX))
    expect(maxThumb.getAttribute('aria-valuenow')).toBe(String(PRICE_SLIDER_MAX))
    expect(screen.getByTestId('price-range-display').textContent).toBe(`${formatVnd(0)} – Không giới hạn`)
  })

  it('commits only once after releasing a continuous pointer drag (AC1, AC4, E1)', () => {
    const { onChange, onApplied } = renderPanel()
    mockSliderRect(1000)
    const minThumb = screen.getByRole('slider', { name: 'Giá tối thiểu' })

    fireEvent.pointerDown(minThumb, { pointerId: 1, clientX: 0, button: 0 })
    fireEvent.pointerMove(minThumb, { pointerId: 1, clientX: 100 })
    fireEvent.pointerMove(minThumb, { pointerId: 1, clientX: 200 })
    expect(onChange).not.toHaveBeenCalled()
    expect((screen.getByLabelText('Giá từ') as HTMLInputElement).value).toBe('1000000')
    expect(screen.getByTestId('price-range-display').textContent).toBe(
      `${formatVnd(1_000_000)} – Không giới hạn`,
    )

    fireEvent.pointerUp(minThumb, { pointerId: 1, clientX: 200 })
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledWith({ minPrice: '1000000', maxPrice: '', page: 1 })
    expect(onApplied).not.toHaveBeenCalled()
  })

  it('clamps min thumb at max thumb so dragging cannot invert the range (AC2)', () => {
    const { onChange } = renderPanel({ minPrice: '500000', maxPrice: '1500000' })
    mockSliderRect(1000)
    const minThumb = screen.getByRole('slider', { name: 'Giá tối thiểu' })

    dragThumb(minThumb, 100, [400, 600, 800])
    expect(minThumb.getAttribute('aria-valuenow')).toBe('1500000')
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledWith({ minPrice: '1500000', maxPrice: '1500000', page: 1 })
  })

  it('treats upper thumb at ceiling as unbounded and labels both at ceiling with ≥ (A1, AC3)', () => {
    const { onChange } = renderPanel({ minPrice: '500000', maxPrice: '2000000' })
    mockSliderRect(1000)
    const maxThumb = screen.getByRole('slider', { name: 'Giá tối đa' })

    dragThumb(maxThumb, 400, [800, 1000])
    expect(screen.getByTestId('price-range-display').textContent).toBe(
      `${formatVnd(500_000)} – Không giới hạn`,
    )
    expect(onChange).toHaveBeenLastCalledWith({ minPrice: '500000', maxPrice: '', page: 1 })

    const minThumb = screen.getByRole('slider', { name: 'Giá tối thiểu' })
    dragThumb(minThumb, 100, [1000])
    expect(screen.getByTestId('price-range-display').textContent).toBe(`≥ ${formatVnd(PRICE_SLIDER_MAX)}`)
    expect(onChange).toHaveBeenLastCalledWith({
      minPrice: String(PRICE_SLIDER_MAX),
      maxPrice: '',
      page: 1,
    })
  })

  it('debounces rapid keyboard arrow presses by 300ms and preserves thumb focus (AC4, AC5)', () => {
    vi.useFakeTimers()
    try {
      const { onChange } = renderPanel()
      const minThumb = screen.getByRole('slider', { name: 'Giá tối thiểu' })
      minThumb.focus()
      expect(document.activeElement).toBe(minThumb)

      fireEvent.keyDown(minThumb, { key: 'ArrowRight' })
      fireEvent.keyDown(minThumb, { key: 'ArrowRight' })
      fireEvent.keyDown(minThumb, { key: 'ArrowRight' })
      expect(onChange).not.toHaveBeenCalled()
      expect(minThumb.getAttribute('aria-valuenow')).toBe('150000')
      expect(document.activeElement).toBe(minThumb)

      act(() => {
        vi.advanceTimersByTime(PRICE_SLIDER_DEBOUNCE_MS)
      })
      expect(onChange).toHaveBeenCalledTimes(1)
      expect(onChange).toHaveBeenCalledWith({ minPrice: '150000', maxPrice: '', page: 1 })
      expect(document.activeElement).toBe(minThumb)
    } finally {
      vi.useRealTimers()
    }
  })

  it('syncs slider thumbs when typing into numeric inputs (A3)', async () => {
    const user = userEvent.setup()
    renderPanel()
    await user.type(screen.getByLabelText('Giá từ'), '250000')
    await user.type(screen.getByLabelText('Giá đến'), '1750000')
    expect(screen.getByRole('slider', { name: 'Giá tối thiểu' }).getAttribute('aria-valuenow')).toBe(
      '250000',
    )
    expect(screen.getByRole('slider', { name: 'Giá tối đa' }).getAttribute('aria-valuenow')).toBe(
      '1750000',
    )
  })

  it('resets slider thumbs and cancels pending keyboard debounce on clear all (A2)', () => {
    vi.useFakeTimers()
    try {
      const { onChange } = renderPanel({ minPrice: '500000', maxPrice: '2000000' })
      const minThumb = screen.getByRole('slider', { name: 'Giá tối thiểu' })
      const maxThumb = screen.getByRole('slider', { name: 'Giá tối đa' })
      minThumb.focus()
      fireEvent.keyDown(minThumb, { key: 'ArrowRight' })
      expect(minThumb.getAttribute('aria-valuenow')).toBe('550000')

      fireEvent.click(screen.getByRole('button', { name: 'Xóa tất cả bộ lọc' }))
      expect(onChange).toHaveBeenCalledTimes(1)
      expect(onChange).toHaveBeenLastCalledWith({
        categoryId: '',
        minPrice: '',
        maxPrice: '',
        minRating: '',
        inStock: false,
        page: 1,
      })
      expect(minThumb.getAttribute('aria-valuenow')).toBe('500000')
      expect(maxThumb.getAttribute('aria-valuenow')).toBe('2000000')

      act(() => {
        vi.advanceTimersByTime(PRICE_SLIDER_DEBOUNCE_MS)
      })
      expect(onChange).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })
})
