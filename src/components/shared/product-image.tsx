import { useState } from 'react'
import { productImageUrl } from '@/lib/media'
import { resolveDefaultProductImage } from '@/lib/product-media'
import { cn } from '@/lib/utils'

export type ProductImageProps = {
  imageRef?: string | null
  alt: string
  categoryNames?: readonly (string | null | undefined)[]
  productName?: string | null
  className?: string
  /** Kept optional for backwards compatibility; fallback uses category SVG. */
  iconClassName?: string
  loading?: 'lazy' | 'eager'
  decoding?: 'async' | 'sync' | 'auto'
}

/**
 * Hiển thị ảnh sản phẩm với fallback tự động sang ảnh mặc định theo danh mục / loại sản phẩm
 * khi thiếu `imageRef`, chưa cấu hình nguồn ảnh, URL không an toàn hoặc tải ảnh bị lỗi.
 */
export function ProductImage({
  imageRef,
  alt,
  categoryNames,
  productName,
  className,
  loading = 'lazy',
  decoding = 'async',
}: ProductImageProps) {
  const resolvedSrc = productImageUrl(imageRef)
  const fallback = resolveDefaultProductImage({
    categoryNames,
    productName: productName ?? (alt || undefined),
  })
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const isUsingFallback = !resolvedSrc || failedSrc === resolvedSrc

  return (
    <img
      src={isUsingFallback ? fallback.src : resolvedSrc}
      alt={alt}
      loading={loading}
      decoding={decoding}
      data-product-image-fallback={isUsingFallback ? fallback.key : undefined}
      onError={isUsingFallback ? undefined : () => setFailedSrc(resolvedSrc)}
      className={cn('size-full object-cover', className)}
    />
  )
}
