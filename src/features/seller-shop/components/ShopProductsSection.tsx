import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, Package, Search, Star, X } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { ProductImage, ServiceFallbackBanner } from '@/components/shared'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { apiListPublicCategories, catalogKeys } from '@/features/catalog-inventory/api'
import { flattenLeafCategories } from '@/features/catalog-inventory/management-helpers'
import { useCachedCategoryNames } from '@/features/catalog-inventory/use-category-names'
import { formatNumber, formatVnd } from '@/lib/format'
import { apiListShopProducts, sellerShopKeys, type ProductSummary, type ShopProductSort } from '../api'

const PAGE_SIZE = 20
const SORT_OPTIONS: ShopProductSort[] = ['newest', 'popular', 'price_asc', 'price_desc']

type ShopProductsSectionProps = {
  shopId: string
}

/** Danh sách sản phẩm công khai của gian hàng (`GET /v1/products?shopId=...`, SVC-PRD) với tìm kiếm, lọc danh mục và Fallback Banner khi SVC-PRD lỗi. */
export function ShopProductsSection({ shopId }: ShopProductsSectionProps) {
  const { t } = useTranslation('sellerShop')
  const [sort, setSort] = useState<ShopProductSort>('newest')
  const [searchInput, setSearchInput] = useState('')
  const [appliedQ, setAppliedQ] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [page, setPage] = useState(1)

  const categoriesQuery = useQuery({
    queryKey: catalogKeys.categories,
    queryFn: apiListPublicCategories,
    staleTime: 5 * 60_000,
    retry: false,
  })
  const leafCategories = useMemo(
    () => flattenLeafCategories(categoriesQuery.data ?? []),
    [categoriesQuery.data],
  )

  const queryParams = {
    sort,
    page,
    pageSize: PAGE_SIZE,
    ...(appliedQ ? { q: appliedQ } : {}),
    ...(categoryId ? { categoryId } : {}),
  }
  const query = useQuery({
    queryKey: sellerShopKeys.publicShopProducts(shopId, queryParams),
    queryFn: () => apiListShopProducts({ shopId, ...queryParams }),
    placeholderData: keepPreviousData,
    retry: false,
  })

  const products = query.data?.data ?? []
  const pagination = query.data?.pagination
  const hasError = query.isError && !query.data
  const hasFilters = Boolean(appliedQ || categoryId)

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setAppliedQ(searchInput.trim())
    setPage(1)
  }

  function handleClearFilters() {
    setSearchInput('')
    setAppliedQ('')
    setCategoryId('')
    setPage(1)
  }

  return (
    <section aria-labelledby="shop-products-heading" className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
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

        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-1.5">
            <label className="relative flex flex-1 items-center sm:w-56">
              <span className="sr-only">{t('publicShop.products.searchLabel')}</span>
              <Search aria-hidden="true" className="pointer-events-none absolute left-2.5 size-4 text-muted-foreground" />
              <input
                type="search"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder={t('publicShop.products.searchPlaceholder')}
                className="h-9 w-full rounded-md border border-input bg-card pr-8 pl-8 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              />
              {searchInput && (
                <button
                  type="button"
                  aria-label={t('publicShop.products.clearSearch')}
                  onClick={() => {
                    setSearchInput('')
                    setAppliedQ('')
                    setPage(1)
                  }}
                  className="absolute right-2 rounded p-0.5 text-muted-foreground hover:text-foreground"
                >
                  <X aria-hidden="true" className="size-3.5" />
                </button>
              )}
            </label>
            <Button type="submit" size="sm" variant="outline">
              {t('publicShop.products.searchButton')}
            </Button>
          </form>

          {leafCategories.length > 0 && (
            <label className="flex items-center gap-2 text-sm">
              <span className="sr-only">{t('publicShop.products.categoryLabel')}</span>
              <select
                value={categoryId}
                onChange={(event) => {
                  setCategoryId(event.target.value)
                  setPage(1)
                }}
                className="h-9 max-w-[220px] rounded-md border border-input bg-card px-2.5 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <option value="">{t('publicShop.products.allCategories')}</option>
                {leafCategories.map((cat) => (
                  <option key={cat.categoryId} value={cat.categoryId}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </label>
          )}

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
      </div>

      {query.isPending && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5" aria-busy="true">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-64 w-full" />
          ))}
        </div>
      )}

      {hasError && (
        <ServiceFallbackBanner
          message={t('publicShop.products.loadError')}
          onRetry={() => void query.refetch()}
          isRetrying={query.isFetching}
        />
      )}

      {query.data && products.length === 0 && (
        <div className="flex flex-col items-center gap-2.5 rounded-lg border border-dashed border-border bg-card py-12 text-center text-sm text-muted-foreground">
          <Package aria-hidden="true" className="size-8" />
          <p>{hasFilters ? t('publicShop.products.emptyFiltered') : t('publicShop.products.empty')}</p>
          {hasFilters && (
            <Button type="button" variant="outline" size="sm" onClick={handleClearFilters}>
              {t('publicShop.products.clearSearch')}
            </Button>
          )}
        </div>
      )}

      {products.length > 0 && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {products.map((product) => (
            <ProductCard key={product.productId} product={product} />
          ))}
        </div>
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

function ProductCard({ product }: { product: ProductSummary }) {
  const { t } = useTranslation('sellerShop')
  const categoryNames = useCachedCategoryNames(product.categoryId)

  return (
    <Link
      to={`/products/${product.productId}`}
      className="group soa-surface soa-card-interactive flex flex-col overflow-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <div className="soa-zoom relative aspect-square w-full border-b border-border/60 bg-muted">
        <ProductImage
          imageRef={product.images?.[0]}
          alt={product.name}
          categoryNames={categoryNames}
          productName={product.name}
          loading="lazy"
        />
        {!product.inStock && (
          <span className="absolute top-2.5 left-2.5 rounded-full bg-foreground/85 px-2.5 py-0.5 text-[11px] font-medium text-background">
            {t('publicShop.products.outOfStock')}
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-2 p-3.5">
        <h3 className="line-clamp-2 min-h-10 text-sm font-medium leading-5 text-foreground transition-colors group-hover:text-primary">{product.name}</h3>
        <p className="mt-auto text-base font-bold text-foreground tabular-nums">
          {product.maxPrice > product.minPrice
            ? `${formatVnd(product.minPrice)} – ${formatVnd(product.maxPrice)}`
            : formatVnd(product.minPrice)}
        </p>
        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground tabular-nums">
          <span className="inline-flex items-center gap-1">
            <Star aria-hidden="true" className="size-3.5 fill-current text-amber-500" />
            {product.ratingAvg.toFixed(1)} ({product.ratingCount})
          </span>
          <span>{t('publicShop.products.soldCount', { count: formatNumber(product.soldCount) })}</span>
        </div>
      </div>
    </Link>
  )
}
