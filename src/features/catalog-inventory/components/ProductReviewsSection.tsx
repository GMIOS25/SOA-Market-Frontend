import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { ProductReviewsPanel } from '@/features/reviews'
import type { Product } from '../api'
import { RatingStars } from './RatingStars'

/**
 * Khối đánh giá (D10). Điểm tổng hợp lấy từ SVC-PRD nên luôn hiển thị được. Danh sách đánh giá (T2-11) gọi
 * SVC-REV bằng MỘT query riêng trong `ProductReviewsPanel`: SVC-REV lỗi thì chỉ khối này hiện Fallback Banner,
 * phần còn lại của trang vẫn chạy (NFR-REL-005).
 */
export function ProductReviewsSection({ product }: { product: Product }) {
  const { t } = useTranslation('catalog')
  const titleId = useId()

  return (
    <section aria-labelledby={titleId} className="soa-surface space-y-3 p-5 sm:p-6">
      <h2 id={titleId} className="border-b border-border pb-3 text-lg font-semibold tracking-[-0.015em] text-foreground sm:text-xl">
        {t('detail.reviews.title')}
      </h2>
      <RatingStars average={product.ratingAvg} count={product.ratingCount} />
      <ProductReviewsPanel productId={product.productId} />
    </section>
  )
}
