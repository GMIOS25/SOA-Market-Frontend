import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import type { Category } from '../api'
import {
  CLEAR_SEARCH_FILTERS,
  countActiveFilters,
  type MinRating,
  type SearchState,
} from '../storefront-helpers'
import { CategoryFilterTree } from './CategoryTree'
import { PriceRangeFilter } from './PriceRangeFilter'

export type SearchFilterPanelProps = {
  categories: Category[]
  value: SearchState
  /** Gọi khi một bộ lọc đổi; kèm `page: 1` để quay về trang đầu. */
  onChange: (patch: Partial<SearchState>) => void
  /** Gọi sau khi khoảng giá hợp lệ được áp dụng hoặc khi xóa bộ lọc (dùng để đóng bottom sheet trên mobile). */
  onApplied?: () => void
  /** Ẩn nút xóa nội tuyến khi đã có thanh footer cố định trên mobile bottom sheet. */
  showClearButton?: boolean
}

const RATING_LABEL_KEYS = {
  '': 'search.filters.rating.all',
  '4': 'search.filters.rating.from4',
  '3': 'search.filters.rating.from3',
} as const satisfies Record<MinRating, string>

/** Bộ lọc tìm kiếm: danh mục, khoảng giá, điểm sao, còn hàng. Dùng trong sidebar (desktop) và bottom sheet (mobile). */
export function SearchFilterPanel({
  categories,
  value,
  onChange,
  onApplied,
  showClearButton = true,
}: SearchFilterPanelProps) {
  const { t } = useTranslation('catalog')
  const baseId = useId()
  const [resetSignal, setResetSignal] = useState(0)

  return (
    <div className="space-y-5 divide-y divide-border [&>*:not(:first-child)]:pt-5">
      <div>
        <h2 className="mb-2.5 text-sm font-semibold text-foreground">{t('search.filters.categoryLabel')}</h2>
        <CategoryFilterTree
          categories={categories}
          selectedId={value.categoryId}
          onSelect={(categoryId) => onChange({ categoryId, page: 1 })}
        />
      </div>

      <PriceRangeFilter
        minPrice={value.minPrice}
        maxPrice={value.maxPrice}
        resetSignal={resetSignal}
        onCommit={(minPrice, maxPrice) => {
          onChange({ minPrice, maxPrice, page: 1 })
        }}
        onSubmit={(minPrice, maxPrice) => {
          onChange({ minPrice, maxPrice, page: 1 })
          onApplied?.()
        }}
      />

      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-foreground">{t('search.filters.ratingLabel')}</legend>
        <div className="space-y-1">
          {(Object.keys(RATING_LABEL_KEYS) as MinRating[]).map((rating) => (
            <label
              key={rating || 'all'}
              className="flex min-h-9 cursor-pointer items-center gap-2.5 rounded-md px-2.5 text-sm text-foreground transition-colors hover:bg-muted/70"
            >
              <input
                type="radio"
                name={`${baseId}-rating`}
                value={rating}
                checked={value.minRating === rating}
                onChange={() => onChange({ minRating: rating, page: 1 })}
                className="size-4 accent-primary"
              />
              {t(RATING_LABEL_KEYS[rating])}
            </label>
          ))}
        </div>
      </fieldset>

      <div>
        <label className="flex min-h-9 cursor-pointer items-center gap-2.5 rounded-md px-2.5 text-sm text-foreground transition-colors hover:bg-muted/70">
          <input
            type="checkbox"
            checked={value.inStock}
            onChange={(event) => onChange({ inStock: event.target.checked, page: 1 })}
            className="size-4 accent-primary"
          />
          {t('search.filters.inStock')}
        </label>

        {showClearButton && countActiveFilters(value) > 0 && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-4 w-full"
            onClick={() => {
              setResetSignal((count) => count + 1)
              onChange(CLEAR_SEARCH_FILTERS)
              onApplied?.()
            }}
          >
            {t('search.filters.clearAll')}
          </Button>
        )}
      </div>
    </div>
  )
}
