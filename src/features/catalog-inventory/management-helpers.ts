import type { Category, SellerInventoryEntry } from './api'

export const DEFAULT_LOW_STOCK_THRESHOLD = 10

export type SellerProductSummaryRow = {
  productId: string
  categoryId?: string
  productName: string
  productStatus: string
  imageRef?: string
  imageCount: number
  minPrice: number
  maxPrice: number
  variantCount: number
  activeVariantCount: number
  lowStockVariantCount: number
  outOfStockVariantCount: number
  minActiveAvailable: number | null
  hasLowStock: boolean
  hasOutOfStock: boolean
  totalOnHand: number
  totalReserved: number
  totalAvailable: number
  skus: string[]
}

export type LeafCategoryOption = {
  categoryId: string
  label: string
}

const ACCEPTED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])
export const MAX_PRODUCT_IMAGE_BYTES = 5 * 1024 * 1024
export const MAX_PRODUCT_IMAGES = 8

/**
 * Nhóm các dòng tồn kho (`GET /v1/seller/inventory`) theo `productId` theo đúng thứ tự sản phẩm mới nhất
 * từ backend để màn hình `/seller/products` hiển thị tổng quan theo từng sản phẩm.
 */
export function groupInventoryByProduct(
  entries: SellerInventoryEntry[],
  lowStockThreshold = DEFAULT_LOW_STOCK_THRESHOLD,
): SellerProductSummaryRow[] {
  const byProduct = new Map<string, SellerProductSummaryRow>()

  for (const entry of entries) {
    if (entry.productStatus === 'DELETED') continue
    const available = Math.max(0, entry.available)
    const isLow = entry.isActive && available > 0 && available <= lowStockThreshold
    const isOut = entry.isActive && available === 0

    const existing = byProduct.get(entry.productId)
    if (!existing) {
      byProduct.set(entry.productId, {
        productId: entry.productId,
        categoryId: entry.categoryId,
        productName: entry.productName,
        productStatus: entry.productStatus,
        imageRef: entry.imageRef || undefined,
        imageCount: entry.imageCount ?? (entry.imageRef ? 1 : 0),
        minPrice: entry.price,
        maxPrice: entry.price,
        variantCount: 1,
        activeVariantCount: entry.isActive ? 1 : 0,
        lowStockVariantCount: isLow ? 1 : 0,
        outOfStockVariantCount: isOut ? 1 : 0,
        minActiveAvailable: entry.isActive ? available : null,
        hasLowStock: isLow,
        hasOutOfStock: isOut,
        totalOnHand: entry.onHand,
        totalReserved: entry.reserved,
        totalAvailable: available,
        skus: [entry.sku],
      })
      continue
    }

    if (!existing.categoryId && entry.categoryId) existing.categoryId = entry.categoryId
    if (!existing.imageRef && entry.imageRef) existing.imageRef = entry.imageRef
    if ((entry.imageCount ?? 0) > existing.imageCount) existing.imageCount = entry.imageCount ?? 0
    existing.minPrice = Math.min(existing.minPrice, entry.price)
    existing.maxPrice = Math.max(existing.maxPrice, entry.price)
    existing.variantCount += 1
    if (entry.isActive) {
      existing.activeVariantCount += 1
      existing.minActiveAvailable =
        existing.minActiveAvailable === null ? available : Math.min(existing.minActiveAvailable, available)
    }
    if (isLow) {
      existing.lowStockVariantCount += 1
      existing.hasLowStock = true
    }
    if (isOut) {
      existing.outOfStockVariantCount += 1
      existing.hasOutOfStock = true
    }
    existing.totalOnHand += entry.onHand
    existing.totalReserved += entry.reserved
    existing.totalAvailable += available
    existing.skus.push(entry.sku)
  }

  return Array.from(byProduct.values())
}

/** Danh sách danh mục lá (cấp 2 hoặc cấp 1 không có con) cho form tạo/sửa sản phẩm. */
export function flattenLeafCategories(tree: Category[]): LeafCategoryOption[] {
  const out: LeafCategoryOption[] = []
  for (const parent of tree) {
    const children = parent.children ?? []
    if (children.length === 0) {
      out.push({ categoryId: parent.categoryId, label: parent.name })
      continue
    }
    for (const child of children) {
      out.push({ categoryId: child.categoryId, label: `${parent.name} > ${child.name}` })
    }
  }
  return out
}

/** Tìm tên hiển thị của danh mục trong cây 2 cấp (trả về ID nếu chưa tìm thấy). */
export function findCategoryName(tree: Category[], categoryId: string): string {
  for (const parent of tree) {
    if (parent.categoryId === categoryId) return parent.name
    for (const child of parent.children ?? []) {
      if (child.categoryId === categoryId) return `${parent.name} > ${child.name}`
    }
  }
  return categoryId
}

export function formatAttributesText(attributes: Record<string, string> | undefined): string {
  if (!attributes) return ''
  const entries = Object.entries(attributes).filter(([k, v]) => k.trim() && v.trim())
  return entries.map(([k, v]) => `${k}: ${v}`).join(' · ')
}

export function validateProductImageFile(file: File): 'type' | 'size' | null {
  if (!ACCEPTED_IMAGE_TYPES.has(file.type)) return 'type'
  if (file.size > MAX_PRODUCT_IMAGE_BYTES) return 'size'
  return null
}
