import { ImageOff } from 'lucide-react'
import { useState } from 'react'
import { productImageUrl } from '@/lib/media'
import { cn } from '@/lib/utils'

export type ProductImageProps = {
  /** `imageRef` của sản phẩm như API trả về (object key hoặc URL). */
  imageRef?: string | null
  alt: string
  className?: string
  /** Lớp của icon giữ chỗ — VD `size-10 p-0` cho ô ảnh lớn. */
  iconClassName?: string
}

/** Ảnh sản phẩm: ghép `imageRef` thành URL và tự thay bằng icon giữ chỗ khi không có ảnh hoặc tải lỗi. */
export function ProductImage({ imageRef, alt, className, iconClassName }: ProductImageProps) {
  const [failedFor, setFailedFor] = useState<string | null>(null)
  const src = failedFor === (imageRef ?? '') ? undefined : productImageUrl(imageRef)

  return src ? (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={() => setFailedFor(imageRef ?? '')}
      className={cn('size-full object-cover', className)}
    />
  ) : (
    <ImageOff aria-hidden="true" className={cn('m-auto size-full p-4 text-muted-foreground', iconClassName)} />
  )
}
