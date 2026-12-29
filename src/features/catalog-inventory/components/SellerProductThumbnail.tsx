import { ProductImage } from '@/components/shared'
import { cn } from '@/lib/utils'

export type SellerProductThumbnailProps = {
  imageRef?: string
  imageCount?: number
  productName: string
  categoryNames?: readonly (string | null | undefined)[]
  size?: 'sm' | 'md' | 'fill'
  onClick?: () => void
  className?: string
}

const SIZE_CLASSES: Record<NonNullable<SellerProductThumbnailProps['size']>, string> = {
  sm: 'size-12 rounded-md',
  md: 'size-14 rounded-lg',
  fill: 'aspect-square w-full rounded-t-lg',
}

/**
 * Ảnh đại diện sản phẩm tái sử dụng cho Nhà bán (`REQ-QOL-008`, `REQ-QOL-015`).
 * Giữ tỷ lệ `1:1`, tải lười, fallback sạch khi rỗng/lỗi và huy hiệu `+N` khi có nhiều ảnh.
 */
export function SellerProductThumbnail({
  imageRef,
  imageCount = 0,
  productName,
  categoryNames,
  size = 'md',
  onClick,
  className,
}: SellerProductThumbnailProps) {
  const extraCount = imageCount > 1 ? imageCount - 1 : 0
  const inner = (
    <>
      <ProductImage
        imageRef={imageRef}
        alt={productName}
        categoryNames={categoryNames}
        productName={productName}
        loading="lazy"
        decoding="async"
        className="size-full object-cover"
      />
      {extraCount > 0 && (
        <span
          aria-label={`Thêm ${extraCount} ảnh`}
          className="absolute right-1 bottom-1 rounded bg-slate-900/75 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white tabular-nums"
        >
          +{extraCount}
        </span>
      )}
    </>
  )

  const frameClass = cn(
    'relative shrink-0 overflow-hidden border border-border bg-[#F1F5F9]',
    SIZE_CLASSES[size],
    className,
  )

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={`Xem nhanh ảnh ${productName}`}
        className={cn(
          frameClass,
          'cursor-pointer focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
        )}
      >
        {inner}
      </button>
    )
  }

  return <div className={frameClass}>{inner}</div>
}
