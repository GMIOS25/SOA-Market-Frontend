import { Check, ChevronLeft, ChevronRight, ZoomIn } from 'lucide-react'
import { useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { ProductImage } from '@/components/shared'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

export type ProductGalleryProps = {
  /** Danh sách `imageRef` gốc (object key hoặc URL); rỗng = hiển thị ảnh mặc định theo loại sản phẩm. */
  images: string[]
  productName: string
  categoryNames?: readonly (string | null | undefined)[]
}

/** Thư viện ảnh sản phẩm: ảnh lớn có lightbox phóng to + hàng ảnh thu nhỏ (dùng bàn phím và trình đọc màn hình được). */
export function ProductGallery({ images, productName, categoryNames }: ProductGalleryProps) {
  const { t } = useTranslation('catalog')
  const imagesKey = images.join('\0')
  const [selection, setSelection] = useState<{ key: string; index: number }>({ key: imagesKey, index: 0 })
  const [lightboxOpen, setLightboxOpen] = useState(false)
  const activeIndex = selection.key === imagesKey ? selection.index : 0
  const safeIndex = Math.min(activeIndex, Math.max(images.length - 1, 0))
  const active = images[safeIndex]
  const canNavigate = images.length > 1

  function setActiveIndex(updater: number | ((prev: number) => number)) {
    setSelection((prev) => {
      const current = prev.key === imagesKey ? prev.index : 0
      const next = typeof updater === 'function' ? updater(current) : updater
      return { key: imagesKey, index: next }
    })
  }

  function goPrev() {
    if (!canNavigate) return
    setActiveIndex((prev) => (prev - 1 + images.length) % images.length)
  }

  function goNext() {
    if (!canNavigate) return
    setActiveIndex((prev) => (prev + 1) % images.length)
  }

  function handleLightboxKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!canNavigate) return
    if (event.key === 'ArrowLeft') {
      event.preventDefault()
      goPrev()
    } else if (event.key === 'ArrowRight') {
      event.preventDefault()
      goNext()
    }
  }

  return (
    // Một cột (dưới 1000px) thì giới hạn lại để ảnh vuông không chiếm cả màn hình đầu tiên.
    <div className="mx-auto w-full max-w-[520px] space-y-3 lg:max-w-none">
      <button
        type="button"
        onClick={() => setLightboxOpen(true)}
        aria-label={t('detail.zoomImageAria', { name: productName })}
        className="group relative block aspect-square w-full cursor-zoom-in overflow-hidden rounded-lg border border-border bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <ProductImage
          imageRef={active}
          alt={t('detail.imageAlt', { index: safeIndex + 1, name: productName })}
          categoryNames={categoryNames}
          productName={productName}
          decoding="async"
        />
        <span
          aria-hidden="true"
          className="absolute right-2.5 bottom-2.5 flex size-8 items-center justify-center rounded-full bg-background/85 text-foreground shadow-sm backdrop-blur-xs transition-opacity group-hover:opacity-100 sm:opacity-0 sm:group-focus-visible:opacity-100"
        >
          <ZoomIn className="size-4" />
        </span>
      </button>

      {canNavigate && (
        <ul className="flex flex-wrap gap-2">
          {images.map((url, index) => {
            const selected = index === safeIndex
            return (
              // Ảnh có thể trùng URL nên key kèm vị trí.
              <li key={`${index}-${url}`}>
                <button
                  type="button"
                  onClick={() => setActiveIndex(index)}
                  aria-label={t('detail.thumbnailAria', { index: index + 1 })}
                  aria-pressed={selected}
                  className={cn(
                    'relative size-16 overflow-hidden rounded-md border-2 bg-muted transition-colors duration-120 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                    selected ? 'border-primary ring-1 ring-primary' : 'border-border hover:border-slate-400',
                  )}
                >
                  <ProductImage
                    imageRef={url}
                    alt=""
                    categoryNames={categoryNames}
                    productName={productName}
                    loading="lazy"
                    decoding="async"
                  />
                  {/* Dấu kiểm để ảnh đang xem không chỉ khác nhau ở màu viền. */}
                  {selected && (
                    <span
                      aria-hidden="true"
                      className="absolute right-0.5 bottom-0.5 flex size-4 items-center justify-center rounded-full bg-primary text-primary-foreground"
                    >
                      <Check className="size-3" />
                    </span>
                  )}
                </button>
              </li>
            )
          })}
        </ul>
      )}

      <Dialog open={lightboxOpen} onOpenChange={setLightboxOpen}>
        <DialogContent
          onKeyDown={handleLightboxKeyDown}
          className="max-w-[calc(100%-2rem)] gap-3 bg-card p-3 sm:max-w-3xl sm:p-4"
        >
          <DialogTitle className="sr-only">
            {t('detail.lightboxTitle', { name: productName })}
          </DialogTitle>
          <DialogDescription className="sr-only">
            {canNavigate ? t('detail.lightboxHint') : productName}
          </DialogDescription>

          <div className="relative flex aspect-square max-h-[75vh] w-full items-center justify-center overflow-hidden rounded-md bg-muted/40">
            <ProductImage
              imageRef={active}
              alt={t('detail.imageAlt', { index: safeIndex + 1, name: productName })}
              categoryNames={categoryNames}
              productName={productName}
              className="object-contain"
              decoding="async"
            />
            {canNavigate && (
              <>
                <button
                  type="button"
                  onClick={goPrev}
                  aria-label={t('detail.prevImage')}
                  className="absolute left-2 flex size-10 items-center justify-center rounded-full border border-border bg-background/90 text-foreground shadow-sm hover:bg-background focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <ChevronLeft aria-hidden="true" className="size-5" />
                </button>
                <button
                  type="button"
                  onClick={goNext}
                  aria-label={t('detail.nextImage')}
                  className="absolute right-2 flex size-10 items-center justify-center rounded-full border border-border bg-background/90 text-foreground shadow-sm hover:bg-background focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <ChevronRight aria-hidden="true" className="size-5" />
                </button>
              </>
            )}
          </div>

          {canNavigate && (
            <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground tabular-nums">
              <span>{t('detail.lightboxCounter', { current: safeIndex + 1, total: images.length })}</span>
              <div className="flex flex-wrap justify-end gap-1.5">
                {images.map((url, index) => (
                  <button
                    key={`lb-${index}-${url}`}
                    type="button"
                    onClick={() => setActiveIndex(index)}
                    aria-label={t('detail.thumbnailAria', { index: index + 1 })}
                    aria-pressed={index === safeIndex}
                    className={cn(
                      'size-11 overflow-hidden rounded border-2 bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                      index === safeIndex ? 'border-primary' : 'border-border hover:border-slate-400',
                    )}
                  >
                    <ProductImage
                      imageRef={url}
                      alt=""
                      categoryNames={categoryNames}
                      productName={productName}
                      loading="lazy"
                    />
                  </button>
                ))}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
