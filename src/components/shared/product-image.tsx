import { useState } from 'react'
import { productImageUrl, resolveDefaultProductImage } from '@/lib/product-media'
import { cn } from '@/lib/utils'

export type ProductImageProps = {
  imageRef?: string | null
  alt: string
  categoryNames?: readonly (string | null | undefined)[]
  productName?: string | null
  className?: string
  loading?: 'lazy' | 'eager'
  decoding?: 'async' | 'sync' | 'auto'
}

/**
 * Hiển thị ảnh sản phẩm với fallback tự động sang ảnh mặc định theo danh mục / loại sản phẩm
 * khi thiếu `imageRef`, chưa cấu hình nguồn ảnh hoặc tải ảnh bị lỗi.
 */
export function ProductImage({
  imageRef,
  alt,
  categoryNames,
  productName,
  className,
  loading,
  decoding,
}: ProductImageProps) {
  const resolvedSrc = productImageUrl(imageRef)
  const fallback = resolveDefaultProductImage({ categoryNames, productName })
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
