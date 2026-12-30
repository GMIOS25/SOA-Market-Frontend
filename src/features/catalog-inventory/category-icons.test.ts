import {
  Baby,
  BookOpen,
  Dumbbell,
  Home,
  LayoutGrid,
  MonitorSmartphone,
  Shirt,
  Sparkles,
  UtensilsCrossed,
} from 'lucide-react'
import { describe, expect, it } from 'vitest'
import { FALLBACK_CATEGORY_ICON, resolveCategoryIcon } from './category-icons'

describe('resolveCategoryIcon (REQ-QOL-005)', () => {
  it.each([
    ['Thời trang', Shirt, 'fashion'],
    ['Điện tử', MonitorSmartphone, 'electronics'],
    ['Gia dụng', Home, 'home'],
    ['Làm đẹp', Sparkles, 'beauty'],
    ['Thể thao', Dumbbell, 'sports'],
    ['Sách và văn phòng phẩm', BookOpen, 'books'],
    ['Đồ chơi và mẹ bé', Baby, 'baby'],
    ['Ẩm thực và thực phẩm', UtensilsCrossed, 'food'],
    ['Công nghệ & Điện tử', MonitorSmartphone, 'electronics'],
    ['Thời trang & Phụ kiện', Shirt, 'fashion'],
    ['Nhà cửa & Đời sống', Home, 'home'],
  ])('maps seeded category "%s" to %s', (name, expectedIcon, expectedKey) => {
    const match = resolveCategoryIcon({ name })
    expect(match.icon).toBe(expectedIcon)
    expect(match.key).toBe(expectedKey)
    expect(match.isFallback).toBe(false)
  })

  it.each(['book-open', 'BookOpen', 'book_open', 'books'])(
    'prioritizes API icon "%s" over slug and name (A1)',
    (apiIcon) => {
      const match = resolveCategoryIcon({
        name: 'Thời trang',
        slug: 'electronics',
        icon: apiIcon,
      })
      expect(match.icon).toBe(BookOpen)
      expect(match.key).toBe('books')
      expect(match.isFallback).toBe(false)
    },
  )

  it('falls through to slug and name when API icon is unrecognized', () => {
    expect(
      resolveCategoryIcon({
        name: 'Thời trang',
        slug: 'my-pham-chinh-hang',
        icon: 'non-existent-icon',
      }),
    ).toEqual({
      icon: Sparkles,
      key: 'beauty',
      isFallback: false,
    })

    expect(
      resolveCategoryIcon({
        name: 'Thời trang',
        slug: 'custom-unmapped-slug',
        icon: 'non-existent-icon',
      }),
    ).toEqual({
      icon: Shirt,
      key: 'fashion',
      isFallback: false,
    })
  })

  it('matches slug when category name is unmapped', () => {
    expect(resolveCategoryIcon({ name: 'Nhóm đặc biệt', slug: 'home' })).toEqual({
      icon: Home,
      key: 'home',
      isFallback: false,
    })
    expect(resolveCategoryIcon({ name: 'Nhóm đặc biệt', slug: 'do-choi-tre-em' })).toEqual({
      icon: Baby,
      key: 'baby',
      isFallback: false,
    })
  })

  it.each([
    'Danh mục bí ẩn mới tạo',
    '',
    'Trả góp sản phẩm',
    'Đồ dùng cá nhân',
    'Hàng đẹp độc lạ',
    'Thực tế ảo',
  ])('returns fallback icon without false positives for "%s" (E1)', (name) => {
    const match = resolveCategoryIcon({ name })
    expect(match.icon).toBe(FALLBACK_CATEGORY_ICON)
    expect(match.icon).toBe(LayoutGrid)
    expect(match.key).toBe('fallback')
    expect(match.isFallback).toBe(true)
  })

  it('folds Vietnamese đ/Đ properly before accent stripping', () => {
    expect(resolveCategoryIcon({ name: 'Đồ chơi & Mẹ bé' }).key).toBe('baby')
    expect(resolveCategoryIcon({ name: 'điện tử tiêu dùng' }).key).toBe('electronics')
  })
})
