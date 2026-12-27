import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/env', () => ({
  env: { apiBaseUrl: 'http://api.test', demoMode: false, mediaBaseUrl: 'http://media.test/public-products/' },
}))

import { env } from '@/lib/env'
import {
  DEFAULT_PRODUCT_IMAGES,
  productImageUrl,
  resolveDefaultProductImage,
  type ProductImageCategoryKey,
} from './product-media'

const mockedEnv = env as unknown as { mediaBaseUrl?: string }

describe('DEFAULT_PRODUCT_IMAGES assets', () => {
  it('points every key to an existing self-contained SVG file in public/images/products', () => {
    const publicDir = path.resolve(process.cwd(), 'public')
    for (const [key, assetPath] of Object.entries(DEFAULT_PRODUCT_IMAGES)) {
      expect(assetPath).toBe(`/images/products/${key}.svg`)
      const filePath = path.join(publicDir, assetPath.replace(/^\/+/, ''))
      expect(existsSync(filePath), `Missing SVG asset for ${key}: ${filePath}`).toBe(true)
      const contents = readFileSync(filePath, 'utf8')
      expect(contents).toContain('<svg')
    }
  })
})

describe('productImageUrl', () => {
  afterEach(() => {
    mockedEnv.mediaBaseUrl = 'http://media.test/public-products/'
  })

  it('handles object keys, leading slashes, absolute URLs, data URLs, and /images/ paths', () => {
    expect(productImageUrl('products/shop-1/a.jpg')).toBe('http://media.test/public-products/products/shop-1/a.jpg')
    expect(productImageUrl('/products/shop-1/a.jpg')).toBe('http://media.test/public-products/products/shop-1/a.jpg')
    expect(productImageUrl('https://cdn.example/a.jpg')).toBe('https://cdn.example/a.jpg')
    expect(productImageUrl('http://cdn.example/a.jpg')).toBe('http://cdn.example/a.jpg')
    expect(productImageUrl('data:image/png;base64,abc')).toBe('data:image/png;base64,abc')
    expect(productImageUrl('blob:http://localhost/123')).toBe('blob:http://localhost/123')
    expect(productImageUrl('/images/products/fashion.svg')).toBe('/images/products/fashion.svg')
  })

  it('returns undefined when ref is empty or mediaBaseUrl is empty or undefined', () => {
    expect(productImageUrl(null)).toBeUndefined()
    expect(productImageUrl(undefined)).toBeUndefined()
    expect(productImageUrl('   ')).toBeUndefined()

    mockedEnv.mediaBaseUrl = ''
    expect(productImageUrl('products/shop-1/a.jpg')).toBeUndefined()

    mockedEnv.mediaBaseUrl = undefined
    expect(productImageUrl('products/shop-1/a.jpg')).toBeUndefined()
  })
})

describe('resolveDefaultProductImage', () => {
  const catalogCases: Array<[string[], ProductImageCategoryKey]> = [
    // Root categories
    [['Thời trang'], 'fashion'],
    [['Điện tử'], 'electronics'],
    [['Gia dụng'], 'home'],
    [['Làm đẹp'], 'beauty'],
    [['Thể thao'], 'sports'],
    [['Sách và văn phòng phẩm'], 'books'],
    [['Đồ chơi và mẹ bé'], 'baby'],
    [['Ẩm thực và thực phẩm'], 'food'],

    // Thời trang leaves
    [['Áo', 'Thời trang'], 'fashion'],
    [['Quần', 'Thời trang'], 'fashion'],
    [['Giày dép', 'Thời trang'], 'footwear'],
    [['Túi xách', 'Thời trang'], 'bags'],
    [['Phụ kiện', 'Thời trang'], 'fashion'],

    // Điện tử leaves + hidden leaf
    [['Điện thoại', 'Điện tử'], 'phones'],
    [['Laptop', 'Điện tử'], 'laptops'],
    [['Tai nghe', 'Điện tử'], 'audio'],
    [['Đồng hồ thông minh', 'Điện tử'], 'watches'],
    [['Phụ kiện điện tử', 'Điện tử'], 'electronics'],
    [['Linh kiện cũ', 'Điện tử'], 'electronics'],

    // Gia dụng leaves
    [['Bếp', 'Gia dụng'], 'home'],
    [['Nội thất', 'Gia dụng'], 'furniture'],
    [['Đồ gia dụng', 'Gia dụng'], 'home'],
    [['Chăm sóc nhà cửa', 'Gia dụng'], 'home'],

    // Làm đẹp leaves
    [['Chăm sóc da', 'Làm đẹp'], 'beauty'],
    [['Trang điểm', 'Làm đẹp'], 'beauty'],
    [['Tóc', 'Làm đẹp'], 'beauty'],
    [['Nước hoa', 'Làm đẹp'], 'beauty'],

    // Thể thao leaves
    [['Giày thể thao', 'Thể thao'], 'footwear'],
    [['Quần áo thể thao', 'Thể thao'], 'sports'],
    [['Dụng cụ tập', 'Thể thao'], 'sports'],
    [['Du lịch cắm trại', 'Thể thao'], 'sports'],

    // Sách và văn phòng phẩm leaves
    [['Sách', 'Sách và văn phòng phẩm'], 'books'],
    [['Văn phòng phẩm', 'Sách và văn phòng phẩm'], 'books'],
    [['Dụng cụ học tập', 'Sách và văn phòng phẩm'], 'books'],
    [['Quà tặng', 'Sách và văn phòng phẩm'], 'books'],

    // Đồ chơi và mẹ bé leaves
    [['Đồ chơi', 'Đồ chơi và mẹ bé'], 'baby'],
    [['Mẹ và bé', 'Đồ chơi và mẹ bé'], 'baby'],
    [['Thực phẩm cho bé', 'Đồ chơi và mẹ bé'], 'baby'],
    [['Đồ dùng nuôi trẻ', 'Đồ chơi và mẹ bé'], 'baby'],

    // Ẩm thực và thực phẩm leaves
    [['Đồ uống', 'Ẩm thực và thực phẩm'], 'food'],
    [['Đồ khô', 'Ẩm thực và thực phẩm'], 'food'],
    [['Trái cây', 'Ẩm thực và thực phẩm'], 'food'],
    [['Đặc sản', 'Ẩm thực và thực phẩm'], 'food'],
  ]

  it.each(catalogCases)('maps category path %j to %s', (categoryNames, expectedKey) => {
    const result = resolveDefaultProductImage({ categoryNames })
    expect(result).toEqual({
      key: expectedKey,
      src: DEFAULT_PRODUCT_IMAGES[expectedKey],
      isFallback: false,
    })
  })

  it('falls back to unambiguous productName matching and guards against Vietnamese diacritic collisions', () => {
    expect(resolveDefaultProductImage({ productName: 'Bình đun siêu tốc' }).key).toBe('home')
    expect(resolveDefaultProductImage({ productName: 'Táo sạch' }).key).toBe('food')
    expect(resolveDefaultProductImage({ productName: 'Áo thun đẹp' }).key).toBe('fashion')
    expect(resolveDefaultProductImage({ productName: 'Dép xỏ ngón đế mềm' }).key).toBe('footwear')
    expect(resolveDefaultProductImage({ productName: 'Tủ quần áo gỗ MDF' }).key).toBe('furniture')
    expect(resolveDefaultProductImage({ productName: 'Củ sạc nhanh GaN 65W' }).key).toBe('electronics')
    expect(resolveDefaultProductImage({ productName: 'Tai nghe Bluetooth ANC Sony WH-Demo' }).key).toBe('audio')
    expect(resolveDefaultProductImage({ productName: 'Set Ly Sứ Thủ Công Kèm Đế Gỗ Bắc Âu' }).key).toBe('home')
    expect(resolveDefaultProductImage({ productName: 'Bình Giữ Nhiệt Inox 316' }).key).toBe('home')
  })

  it('returns default.svg with isFallback=true when nothing matches', () => {
    expect(resolveDefaultProductImage()).toEqual({
      key: 'default',
      src: '/images/products/default.svg',
      isFallback: true,
    })
    expect(resolveDefaultProductImage({ categoryNames: ['Danh mục lạ'], productName: 'Món hàng bí ẩn' })).toEqual({
      key: 'default',
      src: '/images/products/default.svg',
      isFallback: true,
    })
  })
})
