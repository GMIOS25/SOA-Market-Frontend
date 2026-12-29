// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/env', () => ({
  env: { apiBaseUrl: 'http://api.test', demoMode: false, mediaBaseUrl: 'http://media.test/public-products' },
}))

import '@/lib/i18n'
import { ProductImage } from './product-image'
import { ShopPackageCard, ShopPackageItem } from './shop-package-card'

afterEach(cleanup)

describe('ProductImage', () => {
  it('renders resolved media URL when imageRef is valid', () => {
    render(
      <ProductImage
        imageRef="products/shop-1/photo.jpg"
        alt="Áo thun"
        categoryNames={['Áo', 'Thời trang']}
        productName="Áo thun cotton"
      />,
    )
    const img = screen.getByRole('img', { name: 'Áo thun' })
    expect(img.getAttribute('src')).toBe('http://media.test/public-products/products/shop-1/photo.jpg')
    expect(img.getAttribute('data-product-image-fallback')).toBeNull()
  })

  it('renders category default image when imageRef is missing or blank', () => {
    render(
      <ProductImage
        imageRef="   "
        alt="Tai nghe"
        categoryNames={['Tai nghe', 'Điện tử']}
        productName="Tai nghe không dây"
      />,
    )
    const img = screen.getByRole('img', { name: 'Tai nghe' })
    expect(img.getAttribute('src')).toBe('/images/products/audio.svg')
    expect(img.getAttribute('data-product-image-fallback')).toBe('audio')
  })

  it('switches to category default image on error and resets when imageRef changes', () => {
    const { rerender } = render(
      <ProductImage
        imageRef="products/shop-1/broken.jpg"
        alt="Laptop"
        categoryNames={['Laptop', 'Điện tử']}
        productName="Laptop gaming"
      />,
    )
    const img = screen.getByRole('img', { name: 'Laptop' })
    expect(img.getAttribute('src')).toBe('http://media.test/public-products/products/shop-1/broken.jpg')

    fireEvent.error(img)
    expect(img.getAttribute('src')).toBe('/images/products/laptops.svg')
    expect(img.getAttribute('data-product-image-fallback')).toBe('laptops')

    rerender(
      <ProductImage
        imageRef="products/shop-1/fixed.jpg"
        alt="Laptop"
        categoryNames={['Laptop', 'Điện tử']}
        productName="Laptop gaming"
      />,
    )
    expect(img.getAttribute('src')).toBe('http://media.test/public-products/products/shop-1/fixed.jpg')
    expect(img.getAttribute('data-product-image-fallback')).toBeNull()
  })

  it('rewrites internal MinIO URLs onto the configured media origin (BUG-001)', () => {
    render(
      <ProductImage
        imageRef="http://localhost:9000/public-products/products/shop-1/a.png"
        alt="Áo thun"
        categoryNames={['Áo', 'Thời trang']}
        productName="Áo thun cotton"
      />,
    )
    const img = screen.getByRole('img', { name: 'Áo thun' })
    expect(img.getAttribute('src')).toBe('http://media.test/public-products/products/shop-1/a.png')
    expect(img.getAttribute('data-product-image-fallback')).toBeNull()
  })

  it('rejects unsafe data:image/svg+xml URIs and falls back to the safe category SVG', () => {
    render(
      <ProductImage
        imageRef="data:image/svg+xml,<svg onload=alert(1)/>"
        alt="Tai nghe"
        categoryNames={['Tai nghe', 'Điện tử']}
        productName="Tai nghe không dây"
      />,
    )
    const img = screen.getByRole('img', { name: 'Tai nghe' })
    expect(img.getAttribute('src')).toBe('/images/products/audio.svg')
    expect(img.getAttribute('data-product-image-fallback')).toBe('audio')
  })
})

describe('ShopPackageItem with ProductImage', () => {
  it('resolves relative object keys and falls back to product-type default on missing/errored image', () => {
    render(
      <MemoryRouter>
        <ShopPackageCard shop={{ id: 's1', name: 'Shop Demo' }}>
          <ShopPackageItem
            name="Củ sạc nhanh GaN 65W"
            imageRef="products/shop-1/charger.jpg"
            quantity={1}
            unitPrice={350_000}
          />
          <ShopPackageItem
            name="Set Ly Sứ Thủ Công"
            quantity={2}
            unitPrice={180_000}
          />
        </ShopPackageCard>
      </MemoryRouter>,
    )

    const chargerImg = screen.getByRole('img', { name: 'Củ sạc nhanh GaN 65W' })
    expect(chargerImg.getAttribute('src')).toBe('http://media.test/public-products/products/shop-1/charger.jpg')
    fireEvent.error(chargerImg)
    expect(chargerImg.getAttribute('src')).toBe('/images/products/electronics.svg')
    expect(chargerImg.getAttribute('data-product-image-fallback')).toBe('electronics')

    const cupImg = screen.getByRole('img', { name: 'Set Ly Sứ Thủ Công' })
    expect(cupImg.getAttribute('src')).toBe('/images/products/home.svg')
    expect(cupImg.getAttribute('data-product-image-fallback')).toBe('home')
  })
})
