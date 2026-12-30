import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Slider } from '@/components/ui/slider'
import { formatVnd } from '@/lib/format'
import {
  checkPriceRange,
  clampSliderRange,
  digitsOnly,
  PRICE_SLIDER_DEBOUNCE_MS,
  PRICE_SLIDER_MAX,
  PRICE_SLIDER_MIN,
  PRICE_SLIDER_STEP,
  priceStringsToSlider,
  sliderToPriceStrings,
} from '../storefront-helpers'

export type PriceRangeFilterProps = {
  minPrice: string
  maxPrice: string
  /** Tăng lên khi người dùng nhấn "Xóa tất cả bộ lọc" để hủy bản nháp & debounce đang chờ. */
  resetSignal?: number
  /** Gọi khi thả thanh trượt hoặc hết debounce bàn phím (300ms) — không đóng mobile sheet. */
  onCommit: (minPrice: string, maxPrice: string) => void
  /** Gọi khi bấm "Áp dụng khoảng giá" với cặp ô số hợp lệ — cho phép đóng mobile sheet. */
  onSubmit: (minPrice: string, maxPrice: string) => void
}

/**
 * Bộ lọc khoảng giá hai đầu (REQ-QOL-003): thanh trượt VND kèm cặp ô nhập số `Giá từ` / `Giá đến`
 * đồng bộ hai chiều. Không gắn `key` ở component cha để giữ focus bàn phím khi URL cập nhật.
 */
export function PriceRangeFilter({
  minPrice,
  maxPrice,
  resetSignal = 0,
  onCommit,
  onSubmit,
}: PriceRangeFilterProps) {
  const { t } = useTranslation('catalog')
  const baseId = useId()
  const headingId = `${baseId}-heading`
  const errorId = `${baseId}-error`

  const [prevSynced, setPrevSynced] = useState({ minPrice, maxPrice, resetSignal })
  const [min, setMin] = useState(minPrice)
  const [max, setMax] = useState(maxPrice)
  const [hasError, setHasError] = useState(false)

  // Đồng bộ bản nháp theo props URL / resetSignal mà không remount (tránh mất focus đầu trượt).
  if (
    prevSynced.minPrice !== minPrice ||
    prevSynced.maxPrice !== maxPrice ||
    prevSynced.resetSignal !== resetSignal
  ) {
    setPrevSynced({ minPrice, maxPrice, resetSignal })
    setMin(minPrice)
    setMax(maxPrice)
    setHasError(false)
  }

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const interactionSourceRef = useRef<'pointer' | 'keyboard'>('pointer')

  function clearPendingCommit() {
    if (debounceRef.current !== null) {
      clearTimeout(debounceRef.current)
      debounceRef.current = null
    }
  }

  useEffect(() => {
    clearPendingCommit()
    return clearPendingCommit
  }, [minPrice, maxPrice, resetSignal])

  const parsed = checkPriceRange(min, max)
  const sliderValues = priceStringsToSlider(min, max)
  const isUpperUnbounded = parsed.maxPrice === undefined
  const displayMin = parsed.minPrice ?? PRICE_SLIDER_MIN

  const displayRange =
    parsed.maxPrice !== undefined
      ? t('common.priceRange', { min: formatVnd(displayMin), max: formatVnd(parsed.maxPrice) })
      : displayMin >= PRICE_SLIDER_MAX
        ? t('search.filters.priceAtLeast', { min: formatVnd(displayMin) })
        : t('search.filters.priceUnboundedRange', { min: formatVnd(displayMin) })

  function commitIfChanged(nextMin: string, nextMax: string) {
    if (nextMin !== minPrice || nextMax !== maxPrice) {
      onCommit(nextMin, nextMax)
    }
  }

  function handleSliderChange(raw: number[]) {
    const clamped = clampSliderRange(raw, sliderValues[1])
    const next = sliderToPriceStrings(clamped)
    setMin(next.minPrice)
    setMax(next.maxPrice)
    setHasError(false)
  }

  function handleSliderCommit(raw: number[]) {
    const clamped = clampSliderRange(raw, sliderValues[1])
    const next = sliderToPriceStrings(clamped)
    setMin(next.minPrice)
    setMax(next.maxPrice)
    setHasError(false)
    clearPendingCommit()
    if (interactionSourceRef.current === 'pointer') {
      commitIfChanged(next.minPrice, next.maxPrice)
    } else {
      debounceRef.current = setTimeout(() => {
        debounceRef.current = null
        commitIfChanged(next.minPrice, next.maxPrice)
      }, PRICE_SLIDER_DEBOUNCE_MS)
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    clearPendingCommit()
    const checked = checkPriceRange(min.trim(), max.trim())
    // FR-PRD-006 E1: khoảng giá đảo ngược báo lỗi tại chỗ, không gọi API.
    if (checked.inverted) {
      setHasError(true)
      return
    }
    const nextMin = checked.minPrice !== undefined ? String(checked.minPrice) : ''
    const nextMax = checked.maxPrice !== undefined ? String(checked.maxPrice) : ''
    setMin(nextMin)
    setMax(nextMax)
    setHasError(false)
    onSubmit(nextMin, nextMax)
  }

  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId} className="mb-2 text-sm font-semibold text-foreground">
        {t('search.filters.priceLabel')}
      </h2>
      <p
        data-testid="price-range-display"
        className="mb-3 rounded-md bg-muted/70 px-2.5 py-1.5 text-center text-xs font-medium text-foreground tabular-nums"
      >
        {displayRange}
      </p>

      <div className="px-0.5 py-1.5">
        <Slider
          min={PRICE_SLIDER_MIN}
          max={PRICE_SLIDER_MAX}
          step={PRICE_SLIDER_STEP}
          preserveThumbOrder
          minStepsBetweenThumbs={0}
          value={sliderValues}
          onPointerDown={() => {
            interactionSourceRef.current = 'pointer'
            clearPendingCommit()
          }}
          onKeyDown={() => {
            interactionSourceRef.current = 'keyboard'
          }}
          onValueChange={handleSliderChange}
          onValueCommit={handleSliderCommit}
          thumbLabels={[t('search.filters.minPriceSlider'), t('search.filters.maxPriceSlider')]}
          thumbValueTexts={[
            formatVnd(sliderValues[0]),
            isUpperUnbounded
              ? t('search.filters.priceUnboundedAria', { max: formatVnd(PRICE_SLIDER_MAX) })
              : formatVnd(sliderValues[1]),
          ]}
        />
      </div>

      <div
        aria-hidden="true"
        className="mt-1 flex items-center justify-between text-[11px] text-muted-foreground tabular-nums"
      >
        <span>{formatVnd(PRICE_SLIDER_MIN)}</span>
        <span>{t('search.filters.priceCeilingTick', { max: formatVnd(PRICE_SLIDER_MAX) })}</span>
      </div>

      <form onSubmit={handleSubmit} noValidate className="mt-3">
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <Label htmlFor={`${baseId}-min`} className="text-xs text-muted-foreground">
              {t('search.filters.minPrice')}
            </Label>
            <input
              id={`${baseId}-min`}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              placeholder="0"
              value={min}
              onChange={(event) => {
                clearPendingCommit()
                setMin(digitsOnly(event.target.value))
                setHasError(false)
              }}
              aria-invalid={hasError}
              aria-describedby={hasError ? errorId : undefined}
              className="soa-input-sm tabular-nums"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`${baseId}-max`} className="text-xs text-muted-foreground">
              {t('search.filters.maxPrice')}
            </Label>
            <input
              id={`${baseId}-max`}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              placeholder={t('search.filters.maxPricePlaceholder')}
              value={max}
              onChange={(event) => {
                clearPendingCommit()
                setMax(digitsOnly(event.target.value))
                setHasError(false)
              }}
              aria-invalid={hasError}
              aria-describedby={hasError ? errorId : undefined}
              className="soa-input-sm tabular-nums"
            />
          </div>
        </div>
        {hasError && (
          <p id={errorId} role="alert" className="mt-2 text-xs text-status-danger-foreground">
            {t('search.filters.priceRangeInvalid')}
          </p>
        )}
        <Button type="submit" variant="outline" size="sm" className="mt-2.5 w-full">
          {t('search.filters.applyPrice')}
        </Button>
      </form>
    </section>
  )
}
