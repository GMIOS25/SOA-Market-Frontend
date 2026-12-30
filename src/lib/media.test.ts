import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/env', () => ({
  env: { apiBaseUrl: '', demoMode: false, mediaBaseUrl: 'https://cdn.test/minio/public-products/' },
}))

import { env } from '@/lib/env'
import { productImageUrl, resolveMediaUrl, shopLogoUrl } from './media'

const mockedEnv = env as unknown as { mediaBaseUrl: string }

const BASE = 'https://cdn.test/minio/public-products/'

describe('resolveMediaUrl', () => {
  afterEach(() => {
    mockedEnv.mediaBaseUrl = BASE
  })

  it('joins the media base URL with an object key (trailing and leading slashes tolerated)', () => {
    expect(productImageUrl('products/shop-1/a.jpg')).toBe(`${BASE}products/shop-1/a.jpg`)
    expect(productImageUrl('/products/shop-1/a.jpg')).toBe(`${BASE}products/shop-1/a.jpg`)
    expect(productImageUrl(' products/shop-1/a.jpg ')).toBe(`${BASE}products/shop-1/a.jpg`)
  })

  it('does not repeat the bucket when the key already contains it', () => {
    expect(productImageUrl('public-products/products/shop-1/a.jpg')).toBe(`${BASE}products/shop-1/a.jpg`)
    expect(productImageUrl('/Public-Products/products/shop-1/a.jpg')).toBe(`${BASE}products/shop-1/a.jpg`)
  })

  it('keeps a public absolute URL as is', () => {
    expect(productImageUrl('https://cdn.example/a.jpg?sig=1')).toBe('https://cdn.example/a.jpg?sig=1')
    expect(resolveMediaUrl('http://10.0.0.5:9000/public-products/products/shop-1/a.jpg')).toBe(
      'http://10.0.0.5:9000/public-products/products/shop-1/a.jpg',
    )
  })

  it('rebuilds a URL that points at the internal MinIO host (localhost:9000) from the configured media origin (BUG-001)', () => {
    expect(productImageUrl('http://localhost:9000/public-products/products/shop-1/a.png')).toBe(
      `${BASE}products/shop-1/a.png`,
    )
    expect(shopLogoUrl('http://minio:9000/public-shops/shop-1/logo.png')).toBe(
      'https://cdn.test/minio/public-shops/shop-1/logo.png',
    )
  })

  it('returns undefined without an image, without a configured media base URL, or for a value that is not a safe URL', () => {
    expect(productImageUrl(null)).toBeUndefined()
    expect(productImageUrl(undefined)).toBeUndefined()
    expect(productImageUrl('   ')).toBeUndefined()
    expect(productImageUrl('javascript:alert(1)')).toBeUndefined()
    expect(productImageUrl('//evil.test/a.jpg')).toBeUndefined()
    expect(productImageUrl('data:image/png;base64,AAAA')).toBeUndefined()

    mockedEnv.mediaBaseUrl = ''
    expect(productImageUrl('products/shop-1/a.jpg')).toBeUndefined()
    expect(productImageUrl('http://localhost:9000/public-products/products/shop-1/a.jpg')).toBeUndefined()
  })

  it('swaps the bucket of the configured base URL for other public buckets', () => {
    expect(shopLogoUrl('shops/shop-1/logo.png')).toBe('https://cdn.test/minio/public-shops/shops/shop-1/logo.png')
    mockedEnv.mediaBaseUrl = 'https://cdn.test'
    expect(shopLogoUrl('shops/shop-1/logo.png')).toBe('https://cdn.test/public-shops/shops/shop-1/logo.png')
  })
})

describe('resolveMediaUrl with a root-relative media base (SPA served behind Traefik: VITE_MEDIA_BASE_URL="/public-products")', () => {
  it('serves object keys from the same origin', () => {
    mockedEnv.mediaBaseUrl = '/public-products'
    expect(productImageUrl('products/shop-1/a.jpg')).toBe('/public-products/products/shop-1/a.jpg')
    expect(shopLogoUrl('shops/shop-1/logo.png')).toBe('/public-shops/shops/shop-1/logo.png')
  })

  it('rewrites an internal MinIO URL onto the same-origin path', () => {
    mockedEnv.mediaBaseUrl = '/public-products'
    expect(productImageUrl('http://localhost:9000/public-products/products/shop-1/a.png')).toBe(
      '/public-products/products/shop-1/a.png',
    )
    expect(shopLogoUrl('http://minio:9000/public-shops/shop-1/logo.png')).toBe('/public-shops/shop-1/logo.png')
  })

  it('keeps the path prefix of the base and tolerates a trailing slash', () => {
    mockedEnv.mediaBaseUrl = '/minio/public-products/'
    expect(productImageUrl('products/shop-1/a.jpg')).toBe('/minio/public-products/products/shop-1/a.jpg')
    expect(productImageUrl('http://localhost:9000/public-products/products/shop-1/a.png')).toBe(
      '/minio/public-products/products/shop-1/a.png',
    )
    expect(shopLogoUrl('shops/shop-1/logo.png')).toBe('/minio/public-shops/shops/shop-1/logo.png')
    expect(shopLogoUrl('http://minio:9000/public-shops/shop-1/logo.png')).toBe('/minio/public-shops/shop-1/logo.png')
  })

  it('is idempotent when a root-relative path is already prefixed with the base path or prefix+bucket', () => {
    mockedEnv.mediaBaseUrl = '/public-products'
    expect(productImageUrl('/public-products/products/shop-1/a.jpg')).toBe('/public-products/products/shop-1/a.jpg')
    expect(productImageUrl('public-products/products/shop-1/a.jpg')).toBe('/public-products/products/shop-1/a.jpg')

    mockedEnv.mediaBaseUrl = '/minio/public-products/'
    expect(productImageUrl('/minio/public-products/products/shop-1/a.jpg')).toBe(
      '/minio/public-products/products/shop-1/a.jpg',
    )
    expect(productImageUrl('minio/public-products/products/shop-1/a.jpg')).toBe(
      '/minio/public-products/products/shop-1/a.jpg',
    )
  })

  it('still refuses unsafe values including data: and blob: URIs', () => {
    mockedEnv.mediaBaseUrl = '/public-products'
    expect(productImageUrl('//evil.test/a.jpg')).toBeUndefined()
    expect(productImageUrl('javascript:alert(1)')).toBeUndefined()
    expect(productImageUrl('data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>')).toBeUndefined()
    expect(productImageUrl('data:image/png;base64,AAAA')).toBeUndefined()
    expect(productImageUrl('blob:http://localhost/123')).toBeUndefined()
  })
})
