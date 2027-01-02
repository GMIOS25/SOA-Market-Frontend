import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, ChevronLeft, ChevronRight, Flag, MessageSquareReply, X } from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'
import { ServiceFallbackBanner } from '@/components/shared'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { StatusBadge } from '@/components/ui/status-badge'
import { cn } from '@/lib/utils'
import {
  apiListSellerReviewProducts,
  apiListSellerReviews,
  apiReplyReview,
  apiReportReview,
  REASON_MAX,
  REPLY_CONTENT_MAX,
  reviewKeys,
  type SellerReviewDTO,
  type SellerReviewsQuery,
} from '../api'
import { ReviewCard } from '../components/ReviewCard'
import { TextEntryDialog } from '../components/TextEntryDialog'

const PAGE_SIZE = 10
const STAR_FILTERS = [5, 4, 3, 2, 1] as const

/**
 * S6 `/seller/reviews` (FR-REV-003, FR-REV-004, REQ-QOL-015):
 * mặc định hiển thị đánh giá TOÀN BỘ sản phẩm của gian hàng (`GET /v1/seller/reviews`),
 * kèm lọc theo sản phẩm, số sao (1–5) và công tắc "Chưa phản hồi".
 */
export function SellerReviewsPage() {
  const { t } = useTranslation('reviews')
  const queryClient = useQueryClient()
  const selectId = useId()
  const [params, setParams] = useSearchParams()
  const productId = params.get('productId') ?? ''
  const rawStars = Number(params.get('stars'))
  const stars = Number.isInteger(rawStars) && rawStars >= 1 && rawStars <= 5 ? rawStars : 0
  const unrepliedOnly = params.get('replied') === 'false'
  const rawPage = Number(params.get('page'))
  const page = Number.isInteger(rawPage) && rawPage >= 1 ? rawPage : 1

  const [replying, setReplying] = useState<SellerReviewDTO | null>(null)
  const [reporting, setReporting] = useState<SellerReviewDTO | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const productsQuery = useQuery({
    queryKey: reviewKeys.sellerProducts,
    queryFn: apiListSellerReviewProducts,
    retry: false,
  })
  const products = useMemo(() => productsQuery.data ?? [], [productsQuery.data])
  const productNameMap = useMemo(() => {
    const map = new Map<string, string>()
    for (const p of products) map.set(p.productId, p.productName)
    return map
  }, [products])

  const query: SellerReviewsQuery = {
    page,
    pageSize: PAGE_SIZE,
    ...(productId ? { productId } : {}),
    ...(stars ? { stars } : {}),
    ...(unrepliedOnly ? { replied: 'false' } : {}),
  }

  const reviewsQuery = useQuery({
    queryKey: reviewKeys.sellerReviews(query),
    queryFn: () => apiListSellerReviews(query),
    placeholderData: keepPreviousData,
    retry: false,
  })

  function patchParams(patch: Record<string, string | null>) {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === '') next.delete(k)
      else next.set(k, v)
    }
    setParams(next, { replace: true })
  }

  async function handleReply(review: SellerReviewDTO, content: string) {
    await apiReplyReview(review.reviewId, content)
    setNotice(t('reply.success'))
    await queryClient.invalidateQueries({ queryKey: reviewKeys.sellerReviewsAll })
  }

  async function handleReport(review: SellerReviewDTO, reason: string) {
    const res = await apiReportReview(review.reviewId, reason)
    setNotice(t(res.reviewStatus !== 'PUBLISHED' ? 'report.hiddenAfterReport' : 'report.success'))
    await queryClient.invalidateQueries({ queryKey: reviewKeys.sellerReviewsAll })
  }

  const reviews = reviewsQuery.data?.data ?? []
  const pagination = reviewsQuery.data?.pagination
  const hasFilters = Boolean(productId || stars || unrepliedOnly)

  return (
    <div className="flex flex-col gap-5">
      <div className="border-b border-border pb-4">
        <h1 className="text-2xl font-bold tracking-[-0.02em] text-foreground">{t('seller.title')}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t('seller.subtitleAll')}</p>
      </div>

      <section className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4">
        <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-end">
          <div className="flex min-w-0 flex-1 flex-col gap-1.5 sm:max-w-sm">
            <label htmlFor={selectId} className="text-xs font-medium text-muted-foreground">
              {t('seller.productLabel')}
            </label>
            <select
              id={selectId}
              value={productId}
              onChange={(event) => patchParams({ productId: event.target.value || null, page: null })}
              className="soa-input h-9"
            >
              <option value="">{t('seller.allProducts')}</option>
              {products.map((product) => (
                <option key={product.productId} value={product.productId}>
                  {product.productName}
                </option>
              ))}
            </select>
          </div>

          <div role="group" aria-label={t('seller.starsFilterLabel')} className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              aria-pressed={stars === 0}
              onClick={() => patchParams({ stars: null, page: null })}
              className={cn(
                'inline-flex h-8 items-center rounded-full border px-3 text-xs font-medium transition-colors',
                stars === 0
                  ? 'border-primary bg-primary-soft text-primary'
                  : 'border-border bg-background text-muted-foreground hover:text-foreground',
              )}
            >
              {t('seller.allStars')}
            </button>
            {STAR_FILTERS.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={stars === s}
                onClick={() => patchParams({ stars: String(s), page: null })}
                className={cn(
                  'inline-flex h-8 items-center rounded-full border px-2.5 text-xs font-medium transition-colors tabular-nums',
                  stars === s
                    ? 'border-primary bg-primary-soft text-primary'
                    : 'border-border bg-background text-muted-foreground hover:text-foreground',
                )}
              >
                {t('seller.starOption', { count: s })}
              </button>
            ))}
          </div>

          <label className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-full border border-border bg-background px-3 text-xs font-medium">
            <input
              type="checkbox"
              checked={unrepliedOnly}
              onChange={(event) => patchParams({ replied: event.target.checked ? 'false' : null, page: null })}
              className="size-3.5 accent-primary"
            />
            <span>{t('seller.unrepliedOnly')}</span>
          </label>

          {hasFilters && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setParams({}, { replace: true })}
            >
              <X aria-hidden="true" className="size-3.5" />
              {t('seller.clearFilters')}
            </Button>
          )}
        </div>
      </section>

      {notice && (
        <div
          role="status"
          className="flex items-start justify-between gap-2 rounded-md border border-status-success-border bg-status-success px-3 py-2 text-sm text-status-success-foreground"
        >
          <span>{notice}</span>
          <button
            type="button"
            aria-label={t('admin.dismiss')}
            onClick={() => setNotice(null)}
            className="rounded p-0.5 hover:bg-black/5"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        </div>
      )}

      {reviewsQuery.isPending && (
        <div className="space-y-3" aria-busy="true">
          <Skeleton className="h-28 w-full rounded-lg" />
          <Skeleton className="h-28 w-full rounded-lg" />
        </div>
      )}

      {reviewsQuery.isError && !reviewsQuery.data && (
        <ServiceFallbackBanner
          message={t('list.loadError')}
          onRetry={() => void reviewsQuery.refetch()}
          isRetrying={reviewsQuery.isFetching}
        />
      )}

      {reviewsQuery.isSuccess && reviews.length === 0 && (
        <div className="soa-surface flex flex-col items-center gap-2 px-6 py-10 text-center">
          {unrepliedOnly ? (
            <>
              <CheckCircle2 aria-hidden="true" className="size-8 text-status-success-foreground" />
              <p className="text-base font-semibold text-foreground">{t('seller.allRepliedTitle')}</p>
              <p className="text-sm text-muted-foreground">{t('seller.allRepliedDesc')}</p>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">{t('seller.emptyReviews')}</p>
          )}
        </div>
      )}

      {reviews.length > 0 && (
        <ul className="space-y-3">
          {reviews.map((review) => {
            const prodName = productNameMap.get(review.productId)
            return (
              <li key={review.reviewId} className="soa-surface p-4 sm:p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2 text-xs">
                  <span className="font-medium text-foreground">
                    {prodName ?? review.productId.slice(0, 8)}
                  </span>
                  <StatusBadge status={review.status} />
                </div>
                <ReviewCard
                  stars={review.stars}
                  content={review.content}
                  createdAt={review.createdAt}
                  buyerDisplayName={review.buyerDisplayName}
                  imageUrls={review.imageUrls}
                  reply={review.reply}
                  actions={
                    <div className="flex flex-wrap gap-2">
                      {!review.reply && review.status === 'PUBLISHED' && (
                        <Button type="button" size="sm" variant="outline" onClick={() => setReplying(review)}>
                          <MessageSquareReply aria-hidden="true" className="size-3.5" />
                          {t('list.reply')}
                        </Button>
                      )}
                      {review.status === 'PUBLISHED' && (
                        <Button type="button" size="sm" variant="ghost" onClick={() => setReporting(review)}>
                          <Flag aria-hidden="true" className="size-3.5" />
                          {t('list.report')}
                        </Button>
                      )}
                    </div>
                  }
                />
              </li>
            )
          })}
        </ul>
      )}

      {pagination && pagination.totalPages > 1 && (
        <div className="flex items-center justify-end gap-2 text-xs text-muted-foreground">
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-label={t('list.prev')}
            disabled={page <= 1}
            onClick={() => patchParams({ page: page - 1 <= 1 ? null : String(page - 1) })}
          >
            <ChevronLeft aria-hidden="true" className="size-4" />
          </Button>
          <span className="tabular-nums">
            {pagination.page} / {pagination.totalPages}
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-label={t('list.next')}
            disabled={page >= pagination.totalPages}
            onClick={() => patchParams({ page: String(page + 1) })}
          >
            <ChevronRight aria-hidden="true" className="size-4" />
          </Button>
        </div>
      )}

      <TextEntryDialog
        open={replying !== null}
        onOpenChange={(open) => {
          if (!open) setReplying(null)
        }}
        title={t('reply.title')}
        description={t('reply.description')}
        label={t('reply.label')}
        placeholder={t('reply.placeholder')}
        confirmLabel={t('reply.confirm')}
        maxLength={REPLY_CONTENT_MAX}
        onConfirm={async (content) => {
          if (replying) await handleReply(replying, content)
        }}
      />

      <TextEntryDialog
        open={reporting !== null}
        onOpenChange={(open) => {
          if (!open) setReporting(null)
        }}
        title={t('report.title')}
        description={t('report.description')}
        label={t('report.label')}
        placeholder={t('report.placeholder')}
        confirmLabel={t('report.confirm')}
        maxLength={REASON_MAX}
        onConfirm={async (reason) => {
          if (reporting) await handleReport(reporting, reason)
        }}
      />
    </div>
  )
}
