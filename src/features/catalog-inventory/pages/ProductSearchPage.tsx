import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { SearchX, SlidersHorizontal, X } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'
import { ApiError } from '@/api/errors'
import { CopyableId, ServiceFallbackBanner } from '@/components/shared'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'
import { formatNumber, formatVnd } from '@/lib/format'
import { cn } from '@/lib/utils'
import {
  apiListPublicCategories,
  apiSearchProducts,
  catalogKeys,
  type SearchProductsParams,
  type SearchSort,
} from '../api'
import { ProductCard } from '../components/ProductCard'
import { ProductGrid, ProductGridSkeleton } from '../components/ProductGrid'
import { SearchFilterPanel } from '../components/SearchFilterPanel'
import { StorefrontMessage } from '../components/StorefrontState'
import { textFieldClass } from '../components/form-field'
import { findCategoryName } from '../management-helpers'
import {
  CLEAR_SEARCH_CRITERIA,
  CLEAR_SEARCH_FILTERS,
  countActiveFilters,
  hasSearchCriteria,
  searchFromParams,
  searchToParams,
  toSearchQuery,
  type SearchState,
} from '../storefront-helpers'

const SORT_LABEL_KEYS = {
  newest: 'search.sort.newest',
  popular: 'search.sort.popular',
  price_asc: 'search.sort.price_asc',
  price_desc: 'search.sort.price_desc',
} as const satisfies Record<SearchSort, string>

function ClearButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Button type="button" variant="outline" size="sm" onClick={onPress}>
      {label}
    </Button>
  )
}

/** Tìm kiếm, lọc, sắp xếp sản phẩm đang bán (FR-PRD-006). Trạng thái nằm hoàn toàn trên URL (D1). */
export function ProductSearchPage() {
  const { t } = useTranslation('catalog')
  const [params, setParams] = useSearchParams()
  const [filtersOpen, setFiltersOpen] = useState(false)

  const state = useMemo(() => searchFromParams(params), [params])
  // `null` khi khoảng giá trên URL bị đảo ngược: không gửi request, báo lỗi tại chỗ (D2).
  const query = useMemo(() => toSearchQuery(state), [state])
  const filterCount = countActiveFilters(state)

  const categoriesQuery = useQuery({
    queryKey: catalogKeys.categories,
    queryFn: apiListPublicCategories,
    staleTime: 5 * 60_000,
  })
  const resultsQuery = useQuery({
    queryKey: catalogKeys.search(query),
    // `enabled` bên dưới chặn trường hợp `query` là null.
    queryFn: () => apiSearchProducts(query as SearchProductsParams),
    enabled: query !== null,
    placeholderData: keepPreviousData,
  })

  function update(patch: Partial<SearchState>) {
    setParams(searchToParams({ ...state, ...patch }))
  }

  const page = resultsQuery.data
  const items = page?.data ?? []
  const pagination = page?.pagination
  const error = resultsQuery.error
  // Lỗi 4xx do tham số trên URL (VD từ khóa chỉ có dấu câu): thử lại vô ích, phải nói rõ chỗ sai và cho cách sửa.
  const isRejectedRequest = error instanceof ApiError && error.status >= 400 && error.status < 500

  let content: ReactNode
  if (query === null) {
    content = (
      <StorefrontMessage
        icon={<SearchX aria-hidden="true" />}
        title={t('search.emptyFilteredTitle')}
        description={t('search.filters.priceRangeInvalid')}
        action={<ClearButton label={t('search.clearAllFilters')} onPress={() => update(CLEAR_SEARCH_FILTERS)} />}
      />
    )
  } else if (resultsQuery.isPending) {
    content = <ProductGridSkeleton />
  } else if (error) {
    content = isRejectedRequest ? (
      <div
        role="alert"
        className="space-y-2 rounded-md border border-status-danger-border bg-status-danger p-3 text-sm text-status-danger-foreground"
      >
        <p className="font-medium">{t('search.rejectedTitle')}</p>
        {error instanceof ApiError && error.details.length > 0 && (
          <ul className="list-disc space-y-0.5 pl-5">
            {error.details.map((detail, index) => (
              <li key={`${detail.field}-${index}`}>{detail.reason}</li>
            ))}
          </ul>
        )}
        {hasSearchCriteria(state) && (
          <Button type="button" variant="outline" size="xs" onClick={() => update(CLEAR_SEARCH_CRITERIA)}>
            {t('search.clearCriteria')}
          </Button>
        )}
        {error instanceof ApiError && error.correlationId && (
          <p className="flex items-center gap-1 text-xs">
            {t('search.correlationId')}:
            <CopyableId value={error.correlationId} label={t('search.correlationId')} />
          </p>
        )}
      </div>
    ) : (
      <div className="space-y-3">
        <ServiceFallbackBanner
          message={
            error instanceof ApiError && error.isServiceUnavailable ? t('search.unavailable') : error.message
          }
          onRetry={() => void resultsQuery.refetch()}
          isRetrying={resultsQuery.isFetching}
        />
        {filterCount > 0 && (
          <ClearButton label={t('search.clearAllFilters')} onPress={() => update(CLEAR_SEARCH_FILTERS)} />
        )}
      </div>
    )
  } else if (items.length === 0) {
    // Ba kiểu "không có kết quả", mỗi kiểu một cách thoát: còn bộ lọc, chỉ còn từ khóa, hoặc trang cũ đã vượt cuối.
    const filtersActive = filterCount > 0
    const keywordOnly = !filtersActive && Boolean(state.q)
    const pastLastPage = !filtersActive && !keywordOnly && state.page > 1
    let emptyAction: ReactNode
    if (filtersActive) {
      emptyAction = <ClearButton label={t('search.clearAllFilters')} onPress={() => update(CLEAR_SEARCH_FILTERS)} />
    } else if (keywordOnly) {
      emptyAction = <ClearButton label={t('search.clearKeyword')} onPress={() => update(CLEAR_SEARCH_CRITERIA)} />
    } else if (pastLastPage) {
      emptyAction = <ClearButton label={t('search.backToFirstPage')} onPress={() => update({ page: 1 })} />
    }
    content = (
      <StorefrontMessage
        icon={<SearchX aria-hidden="true" />}
        title={
          filtersActive
            ? t('search.emptyFilteredTitle')
            : keywordOnly
              ? t('search.emptyKeywordTitle')
              : pastLastPage
                ? t('search.emptyPageTitle')
                : t('search.emptyTitle')
        }
        description={
          filtersActive || keywordOnly
            ? (page?.suggestion ?? t('search.emptyFilteredDescription'))
            : pastLastPage
              ? t('search.emptyPageDescription')
              : t('search.emptyDescription')
        }
        action={emptyAction}
      />
    )
  } else {
    content = (
      <>
        <ProductGrid>
          {items.map((item) => (
            <ProductCard key={item.productId} product={item} />
          ))}
        </ProductGrid>
        {pagination && pagination.totalPages > 1 && (
          <nav
            aria-label={t('search.pagination.label')}
            className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground"
          >
            <span className="tabular-nums">
              {t('search.pagination.summary', { page: pagination.page, totalPages: pagination.totalPages })}
            </span>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={pagination.page <= 1 || resultsQuery.isFetching}
                onClick={() => update({ page: pagination.page - 1 })}
              >
                {t('search.pagination.prev')}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={pagination.page >= pagination.totalPages || resultsQuery.isFetching}
                onClick={() => update({ page: pagination.page + 1 })}
              >
                {t('search.pagination.next')}
              </Button>
            </div>
          </nav>
        )}
      </>
    )
  }

  const categories = useMemo(() => categoriesQuery.data ?? [], [categoriesQuery.data])

  const activeChips = useMemo(() => {
    const chips: Array<{ key: string; label: string; onRemove: () => void }> = []
    if (state.categoryId) {
      const catName = findCategoryName(categories, state.categoryId)
      chips.push({
        key: 'category',
        label: t('search.activeChips.category', { name: catName }),
        onRemove: () => update({ categoryId: '', page: 1 }),
      })
    }
    if (state.minPrice || state.maxPrice) {
      const minNum = state.minPrice ? Number(state.minPrice) : null
      const maxNum = state.maxPrice ? Number(state.maxPrice) : null
      const label =
        minNum !== null && maxNum !== null
          ? t('search.activeChips.priceRange', { min: formatVnd(minNum), max: formatVnd(maxNum) })
          : minNum !== null
            ? t('search.activeChips.priceMin', { min: formatVnd(minNum) })
            : t('search.activeChips.priceMax', { max: formatVnd(maxNum ?? 0) })
      chips.push({
        key: 'price',
        label,
        onRemove: () => update({ minPrice: '', maxPrice: '', page: 1 }),
      })
    }
    if (state.minRating) {
      chips.push({
        key: 'rating',
        label: t('search.activeChips.rating', { stars: state.minRating }),
        onRemove: () => update({ minRating: '', page: 1 }),
      })
    }
    if (state.inStock) {
      chips.push({
        key: 'inStock',
        label: t('search.activeChips.inStock'),
        onRemove: () => update({ inStock: false, page: 1 }),
      })
    }
    return chips
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categories, state.categoryId, state.minPrice, state.maxPrice, state.minRating, state.inStock, t])

  const filterPanel = (onApplied?: () => void, showInlineClear = true) => (
    <SearchFilterPanel
      categories={categories}
      value={state}
      onChange={update}
      onApplied={onApplied}
      showClearButton={showInlineClear}
    />
  )

  return (
    // `SheetTrigger` giữ nút "Bộ lọc" làm nơi trở về focus khi đóng bottom sheet.
    <Sheet open={filtersOpen} onOpenChange={setFiltersOpen}>
      <div className="space-y-6">
        <header className="border-b border-border pb-4">
          <h1 className="text-2xl font-bold tracking-[-0.02em] text-foreground sm:text-3xl">
            {state.q ? t('search.titleWithQuery', { q: state.q }) : t('search.title')}
          </h1>
        </header>

        <div className="grid gap-6 lg:grid-cols-[268px_minmax(0,1fr)] lg:items-start">
          <aside className="hidden lg:sticky lg:top-20 lg:block" aria-label={t('search.filtersLabel')}>
            <div className="soa-surface p-5">{filterPanel()}</div>
          </aside>

          <div className="min-w-0 space-y-5">
            <div className="soa-surface flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <p aria-live="polite" className="text-sm text-muted-foreground tabular-nums">
                {pagination
                  ? t('search.resultCount', { count: formatNumber(pagination.totalItems) })
                  : resultsQuery.isError
                    ? null
                    : t('search.loading')}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <SheetTrigger asChild>
                  <Button type="button" variant="outline" className="lg:hidden">
                    <SlidersHorizontal aria-hidden="true" />
                    {filterCount > 0
                      ? t('search.filters.openWithCount', { count: filterCount })
                      : t('search.filters.open')}
                  </Button>
                </SheetTrigger>
                <div className="flex items-center gap-2">
                  <Label htmlFor="catalog-sort" className="text-sm text-muted-foreground">
                    {t('search.sortLabel')}
                  </Label>
                  <select
                    id="catalog-sort"
                    value={state.sort}
                    onChange={(event) => update({ sort: event.target.value as SearchSort, page: 1 })}
                    className={cn(textFieldClass, 'w-auto')}
                  >
                    {(Object.keys(SORT_LABEL_KEYS) as SearchSort[]).map((sort) => (
                      <option key={sort} value={sort}>
                        {t(SORT_LABEL_KEYS[sort])}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {activeChips.length > 0 && (
              <div
                aria-label={t('search.activeChips.label')}
                className="flex flex-wrap items-center gap-2"
              >
                {activeChips.map((chip) => (
                  <span
                    key={chip.key}
                    className="inline-flex items-center gap-1 rounded-full border border-primary/25 bg-primary-soft px-3 py-1 text-xs font-medium text-primary"
                  >
                    <span>{chip.label}</span>
                    <button
                      type="button"
                      onClick={chip.onRemove}
                      aria-label={t('search.activeChips.remove', { label: chip.label })}
                      className="inline-flex size-4 items-center justify-center rounded-full hover:bg-primary/15 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                      <X aria-hidden="true" className="size-3" />
                    </button>
                  </span>
                ))}
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() => update(CLEAR_SEARCH_FILTERS)}
                >
                  {t('search.clearAllFilters')}
                </Button>
              </div>
            )}

            <div aria-busy={resultsQuery.isPlaceholderData}>{content}</div>
          </div>
        </div>
      </div>

      {/* Mobile: cùng một bảng bộ lọc trong bottom sheet với sticky footer (Brief §5.2, REQ-QOL-010). */}
      <SheetContent side="bottom" className="flex max-h-[85dvh] flex-col gap-0 p-0">
        <SheetHeader className="shrink-0 border-b border-border">
          <SheetTitle>{t('search.filtersLabel')}</SheetTitle>
          <SheetDescription>{t('search.filtersDescription')}</SheetDescription>
        </SheetHeader>
        <div className="flex-1 overflow-y-auto p-4">{filterPanel(() => setFiltersOpen(false), false)}</div>
        <div className="sticky bottom-0 flex shrink-0 items-center gap-2 border-t border-border bg-card p-3">
          {filterCount > 0 && (
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              onClick={() => {
                update(CLEAR_SEARCH_FILTERS)
                setFiltersOpen(false)
              }}
            >
              {t('search.filters.clearAll')}
            </Button>
          )}
          <Button type="button" className="flex-1" onClick={() => setFiltersOpen(false)}>
            {t('search.activeChips.applyMobile')}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  )
}
