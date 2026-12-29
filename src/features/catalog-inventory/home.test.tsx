// @vitest-environment jsdom
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/env', () => ({
  env: { apiBaseUrl: 'http://api.test', demoMode: false, mediaBaseUrl: 'http://media.test/public-products' },
}))

import type { Category } from './api'
import { HomePage } from './pages/HomePage'
import { CATEGORY_ROOT_ID, makeCategories, makeProductSummary, makeSearchPage } from './test-fixtures'
import { errorResponse, jsonResponse, renderAt, requestOf } from './test-utils'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

function mockCatalog(
  options: {
    failSort?: 'newest' | 'popular'
    failCategoriesCount?: number
    categories?: Category[]
    soldCounts?: [number, number]
  } = {},
) {
  const searchCalls: string[] = []
  let categoryCalls = 0
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const req = requestOf(input, init)
    if (req.url.pathname === '/v1/categories') {
      categoryCalls += 1
      if (options.failCategoriesCount && categoryCalls <= options.failCategoriesCount) {
        return errorResponse(503, 'SERVICE_UNAVAILABLE', 'Vui lòng thử lại sau')
      }
      return jsonResponse({ data: options.categories ?? makeCategories() })
    }
    if (req.url.pathname === '/v1/products' && req.method === 'GET') {
      const sort = req.url.searchParams.get('sort') ?? 'newest'
      searchCalls.push(`${sort}:${req.url.searchParams.get('pageSize')}`)
      if (sort === options.failSort) return errorResponse(503, 'SERVICE_UNAVAILABLE', 'Vui lòng thử lại sau')
      const soldCounts = options.soldCounts ?? [321, 321]
      return jsonResponse(
        makeSearchPage([
          makeProductSummary({ productId: 'prod-a', name: `Sản phẩm ${sort} A`, soldCount: soldCounts[0] }),
          makeProductSummary({ productId: 'prod-b', name: `Sản phẩm ${sort} B`, soldCount: soldCounts[1] }),
        ]),
      )
    }
    return errorResponse(404, 'NOT_FOUND', 'Not found')
  })
  return { searchCalls, getCategoryCalls: () => categoryCalls }
}

const route = <Route path="/" element={<HomePage />} />

describe('HomePage (T3-06)', () => {
  it('renders the category tree and one grid per section, each from its own search query (D5)', async () => {
    const { searchCalls } = mockCatalog()
    renderAt('/', route)

    const newest = (await screen.findByRole('heading', { name: 'Sản phẩm mới nhất' })).closest('section')
    const popular = screen.getByRole('heading', { name: 'Bán chạy' }).closest('section')
    expect(newest).toBeTruthy()
    expect(popular).toBeTruthy()

    expect(await within(newest as HTMLElement).findByText('Sản phẩm newest A')).toBeTruthy()
    expect(await within(popular as HTMLElement).findByText('Sản phẩm popular B')).toBeTruthy()
    expect(within(newest as HTMLElement).queryByText('Sản phẩm popular A')).toBeNull()

    expect(screen.getByRole('link', { name: 'Thời trang' }).getAttribute('href')).toBe(
      `/products?categoryId=${CATEGORY_ROOT_ID}`,
    )
    expect(screen.getAllByRole('link', { name: 'Xem tất cả' }).map((link) => link.getAttribute('href'))).toEqual([
      '/products',
      '/products?sort=popular',
    ])
    expect([...new Set(searchCalls)].sort()).toEqual(['newest:20', 'popular:20'])
  })

  it('degrades only the failing section (NFR-REL-005)', async () => {
    mockCatalog({ failSort: 'popular' })
    renderAt('/', route)

    const banner = await screen.findByText('Hệ thống tìm kiếm đang tạm gián đoạn. Vui lòng thử lại sau ít phút.')
    const section = banner.closest('section')
    expect(within(section as HTMLElement).getByRole('heading', { name: 'Bán chạy' })).toBeTruthy()
    expect(await screen.findByText('Sản phẩm newest A')).toBeTruthy()
    expect(screen.queryByText('Sản phẩm popular A')).toBeNull()
  })

  it('degrades only categories on 503 and retries into icon cards (REQ-QOL-005 E3)', async () => {
    const user = userEvent.setup()
    const { getCategoryCalls } = mockCatalog({ failCategoriesCount: 1 })
    renderAt('/', route)

    const banner = await screen.findByText('Tạm thời chưa tải được danh mục sản phẩm.')
    const categoriesSection = banner.closest('section') as HTMLElement
    expect(within(categoriesSection).getByRole('heading', { name: 'Danh mục sản phẩm' })).toBeTruthy()
    expect(await screen.findByText('Sản phẩm newest A')).toBeTruthy()
    expect(await screen.findByText('Sản phẩm popular B')).toBeTruthy()

    await user.click(within(categoriesSection).getByRole('button', { name: 'Thử tải lại khối này' }))
    const fashionLink = await within(categoriesSection).findByRole('link', { name: 'Thời trang' })
    expect(fashionLink.querySelector('[data-category-icon="fashion"] svg[aria-hidden="true"]')).toBeTruthy()
    expect(getCategoryCalls()).toBe(2)
  })

  it('renders icons for every visible category card including unmapped custom categories (REQ-QOL-005 AC1-AC3)', async () => {
    const customId = '99999999-9999-4999-8999-999999999999'
    const categories: Category[] = [
      ...makeCategories(),
      {
        categoryId: customId,
        name: 'Bộ sưu tập độc quyền',
        level: 1,
        status: 'VISIBLE',
        sortOrder: 3,
        children: [],
      },
    ]
    mockCatalog({ categories })
    renderAt('/', route)

    const heading = await screen.findByRole('heading', { name: 'Danh mục sản phẩm' })
    const section = heading.closest('section') as HTMLElement
    const customLink = await within(section).findByRole('link', { name: 'Bộ sưu tập độc quyền' })
    const cards = section.querySelectorAll('[data-category-icon]')
    expect(cards).toHaveLength(3)
    for (const badge of cards) {
      expect(badge.getAttribute('aria-hidden')).toBe('true')
      expect(badge.querySelector('svg[aria-hidden="true"]')).toBeTruthy()
    }
    expect(customLink.querySelector('[data-category-icon]')?.getAttribute('data-category-icon')).toBe('fallback')
    expect(customLink.getAttribute('href')).toBe(`/products?categoryId=${customId}`)
  })

  it('BUG-018: hides "Bán chạy" while no product has been sold, so it never repeats "Sản phẩm mới nhất"', async () => {
    mockCatalog({ soldCounts: [0, 0] })
    renderAt('/', route)

    expect(await screen.findByText('Sản phẩm newest A')).toBeTruthy()
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Bán chạy' })).toBeNull())
    expect(screen.getAllByRole('link', { name: 'Xem tất cả' })).toHaveLength(1)
  })

  it('BUG-018: lists only products that actually sold under "Bán chạy"', async () => {
    mockCatalog({ soldCounts: [5, 0] })
    renderAt('/', route)

    const popular = (await screen.findByRole('heading', { name: 'Bán chạy' })).closest('section')
    expect(await within(popular as HTMLElement).findByText('Sản phẩm popular A')).toBeTruthy()
    expect(within(popular as HTMLElement).queryByText('Sản phẩm popular B')).toBeNull()
  })
})
