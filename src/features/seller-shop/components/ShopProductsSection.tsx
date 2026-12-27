import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, Package } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ServiceFallbackBanner } from '@/components/shared'
import { Button } from '@/components/ui/button'
import { ProductCard } from '@/features/catalog-inventory/components/ProductCard'
import { ProductGrid, ProductGridSkeleton } from '@/features/catalog-inventory/components/ProductGrid'
import { apiListShopProducts, sellerShopKeys, type ShopProductSort } from '../api'

const PAGE_SIZE = 20
const SORT_OPTIONS: ShopProductSort[] = ['newest', 'popular', 'price_asc', 'price_desc']

type ShopProductsSectionProps = {
  shopId: string
}

/** Danh sách sản phẩm công khai của gian hàng (`GET /v1/products?shopId=...`, SVC-PRD) với Fallback Banner khi SVC-PRD lỗi. */
export function ShopProductsSection({ shopId }: ShopProductsSectionProps) {
  const { t } = useTranslation('sellerShop')
  const [sort, setSort] = useState<ShopProductSort>('newest')
  const [page, setPage] = useState(1)

  const queryParams = { sort, page, pageSize: PAGE_SIZE }
  const query = useQuery({
    queryKey: sellerShopKeys.publicShopProducts(shopId, queryParams),
    queryFn: () => apiListShopProducts({ shopId, ...queryParams }),
    placeholderData: keepPreviousData,
    retry: false,
  })

  const products = query.data?.data ?? []
  const pagination = query.data?.pagination
  const hasError = query.isError && !query.data

  return (
    <section aria-labelledby="shop-products-heading" className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-baseline gap-2">
          <h2 id="shop-products-heading" className="text-lg font-semibold">
            {t('publicShop.products.title')}
          </h2>
          {pagination && (
            <span className="text-sm text-muted-foreground tabular-nums">
              ({t('publicShop.products.count', { count: pagination.totalItems })})
            </span>
          )}
        </div>

        <label className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">{t('publicShop.products.sortLabel')}</span>
          <select
            value={sort}
            onChange={(event) => {
              setSort(event.target.value as ShopProductSort)
              setPage(1)
            }}
            className="h-9 rounded-md border border-input bg-card px-2.5 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {t(`publicShop.products.sort.${option}`)}
              </option>
            ))}
          </select>
        </label>
      </div>

      {query.isPending && (
        <ProductGridSkeleton count={5} />
      )}

      {hasError && (
        <ServiceFallbackBanner
          message={t('publicShop.products.loadError')}
          onRetry={() => void query.refetch()}
          isRetrying={query.isFetching}
        />
      )}

      {query.data && products.length === 0 && (
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border bg-card py-12 text-center text-sm text-muted-foreground">
          <Package aria-hidden="true" className="size-8" />
          {t('publicShop.products.empty')}
        </div>
      )}

      {products.length > 0 && (
        <ProductGrid>
          {products.map((product) => (
            <ProductCard key={product.productId} product={product} />
          ))}
        </ProductGrid>
      )}

      {pagination && pagination.totalPages > 1 && (
        <nav className="flex items-center justify-between gap-3 text-sm" aria-label={t('publicShop.products.pagination.summary', pagination)}>
          <span className="text-muted-foreground tabular-nums">{t('publicShop.products.pagination.summary', pagination)}</span>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={page <= 1 || query.isFetching}
              onClick={() => setPage((p) => p - 1)}
            >
              <ChevronLeft aria-hidden="true" />
              {t('publicShop.products.pagination.prev')}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={page >= pagination.totalPages || query.isFetching}
              onClick={() => setPage((p) => p + 1)}
            >
              {t('publicShop.products.pagination.next')}
              <ChevronRight aria-hidden="true" />
            </Button>
          </div>
        </nav>
      )}
    </section>
  )
}
