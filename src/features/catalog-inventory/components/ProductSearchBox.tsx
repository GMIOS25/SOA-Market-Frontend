import { Clock, ImageOff, Search, X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { isAbortError } from '@/api/errors'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { formatVnd } from '@/lib/format'
import { cn } from '@/lib/utils'
import { apiSearchProducts, type ProductSummary } from '../api'
import { productImageUrl } from '../media'
import {
  addSearchHistory,
  clampSearchKeyword,
  clearSearchHistory,
  hasSearchableContent,
  highlightMatches,
  removeSearchHistory,
  SUGGESTION_DEBOUNCE_MS,
  SUGGESTION_PAGE_SIZE,
  useSearchHistory,
} from '../search-history'
import { SEARCH_QUERY_MAX_LENGTH } from '../storefront-helpers'

type SuggestionState = {
  settledQuery: string
  items: ProductSummary[]
  error: boolean
  loading: boolean
}

const INITIAL_SUGGESTION_STATE: SuggestionState = {
  settledQuery: '',
  items: [],
  error: false,
  loading: false,
}

function useProductSuggestions(rawInput: string, enabled: boolean) {
  const query = clampSearchKeyword(rawInput)
  const isBlank = query.length === 0
  const isValidKeyword = !isBlank && hasSearchableContent(query)
  const [state, setState] = useState<SuggestionState>(INITIAL_SUGGESTION_STATE)

  useEffect(() => {
    if (!enabled || !isValidKeyword) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      setState((prev) => ({ ...prev, loading: true, error: false }))
      apiSearchProducts({ q: query, page: 1, pageSize: SUGGESTION_PAGE_SIZE }, { signal: controller.signal })
        .then((page) => {
          if (controller.signal.aborted) return
          setState({
            settledQuery: query,
            items: (page.data ?? []).slice(0, SUGGESTION_PAGE_SIZE),
            error: false,
            loading: false,
          })
        })
        .catch((err: unknown) => {
          if (controller.signal.aborted || isAbortError(err)) return
          setState({ settledQuery: query, items: [], error: true, loading: false })
        })
    }, SUGGESTION_DEBOUNCE_MS)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [enabled, isValidKeyword, query])

  const isCurrent = state.settledQuery === query
  return {
    query,
    isBlank,
    isValidKeyword,
    items: isCurrent ? state.items : [],
    isError: isCurrent && state.error,
    isLoading: enabled && isValidKeyword && (state.loading || !isCurrent),
  }
}

type SearchOption =
  | { kind: 'history'; keyword: string }
  | { kind: 'product'; product: ProductSummary }
  | { kind: 'viewAll'; keyword: string }

/**
 * Thanh tìm kiếm sản phẩm dùng chung ở Header Cổng Người mua và `/products` (REQ-QOL-004):
 * - Focus khi ô rỗng → lịch sử tìm kiếm gần đây (localStorage, tối đa 10 mục).
 * - Đang gõ từ khóa hợp lệ → gợi ý sản phẩm trực tiếp qua `GET /v1/products` có debounce + AbortController.
 */
export function ProductSearchBox({ className }: { className?: string }) {
  const { t } = useTranslation()
  const { t: tCatalog } = useTranslation('catalog')
  const navigate = useNavigate()
  const location = useLocation()
  const [params] = useSearchParams()
  const baseId = useId()
  const popupId = `${baseId}-popup`
  const containerRef = useRef<HTMLDivElement>(null)
  const history = useSearchHistory()

  const currentQuery = clampSearchKeyword(params.get('q') ?? '')
  const routeSyncKey = `${location.pathname}\0${currentQuery}`
  const [prevRouteSyncKey, setPrevRouteSyncKey] = useState(routeSyncKey)
  const [inputValue, setInputValue] = useState(currentQuery)
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)

  if (routeSyncKey !== prevRouteSyncKey) {
    setPrevRouteSyncKey(routeSyncKey)
    setInputValue(currentQuery)
    setOpen(false)
    setActiveIndex(-1)
  }

  const suggestions = useProductSuggestions(inputValue, open)

  let mode: 'history' | 'suggestions' | 'closed' = 'closed'
  if (open) {
    if (suggestions.isBlank) {
      mode = history.length > 0 ? 'history' : 'closed'
    } else if (suggestions.isValidKeyword) {
      mode = 'suggestions'
    }
  }
  const isDropdownVisible = mode !== 'closed'

  const options: SearchOption[] =
    mode === 'history'
      ? history.map((keyword) => ({ kind: 'history', keyword }))
      : mode === 'suggestions'
        ? [
            ...suggestions.items.map((product) => ({ kind: 'product' as const, product })),
            { kind: 'viewAll', keyword: suggestions.query },
          ]
        : []

  const safeActiveIndex = activeIndex >= 0 && activeIndex < options.length ? activeIndex : -1
  const activeOptionId =
    isDropdownVisible && safeActiveIndex >= 0 ? `${baseId}-option-${safeActiveIndex}` : undefined

  useEffect(() => {
    if (!open) return
    function handlePointerDown(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false)
        setActiveIndex(-1)
      }
    }
    document.addEventListener('pointerdown', handlePointerDown)
    return () => document.removeEventListener('pointerdown', handlePointerDown)
  }, [open])

  function navigateToSearch(raw: string) {
    const q = clampSearchKeyword(raw)
    if (q && hasSearchableContent(q)) addSearchHistory(q)
    setOpen(false)
    setActiveIndex(-1)
    setInputValue(q)
    navigate(q ? `/products?q=${encodeURIComponent(q)}` : '/products')
  }

  function navigateToProduct(product: ProductSummary) {
    if (suggestions.query && hasSearchableContent(suggestions.query)) {
      addSearchHistory(suggestions.query)
    }
    setOpen(false)
    setActiveIndex(-1)
    navigate(`/products/${product.productId}`)
  }

  function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    navigateToSearch(inputValue)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      if (!open) {
        setOpen(true)
        if (options.length > 0) setActiveIndex(0)
        return
      }
      if (options.length > 0) {
        setActiveIndex((prev) => (prev < 0 || prev >= options.length - 1 ? 0 : prev + 1))
      }
      return
    }
    if (event.key === 'ArrowUp') {
      if (isDropdownVisible && options.length > 0) {
        event.preventDefault()
        setActiveIndex((prev) => (prev <= 0 ? options.length - 1 : prev - 1))
      }
      return
    }
    if (event.key === 'Enter') {
      if (isDropdownVisible && safeActiveIndex >= 0) {
        event.preventDefault()
        const selected = options[safeActiveIndex]
        if (!selected) return
        if (selected.kind === 'product') navigateToProduct(selected.product)
        else navigateToSearch(selected.keyword)
      }
      return
    }
    if (event.key === 'Escape' && isDropdownVisible) {
      event.preventDefault()
      setOpen(false)
      setActiveIndex(-1)
    }
  }

  return (
    <div
      ref={containerRef}
      className={cn('relative', className)}
      onBlur={(event) => {
        if (!containerRef.current?.contains(event.relatedTarget as Node | null)) {
          setOpen(false)
          setActiveIndex(-1)
        }
      }}
    >
      <form
        role="search"
        onSubmit={handleFormSubmit}
        className="flex h-10 w-full items-center overflow-hidden rounded-md border border-input bg-background/70 transition-[border-color,box-shadow,background-color] duration-120 hover:border-slate-400 focus-within:border-primary focus-within:bg-card focus-within:ring-2 focus-within:ring-ring/25"
      >
        <label htmlFor="header-search" className="sr-only">
          {t('header.searchLabel')}
        </label>
        <input
          id="header-search"
          name="q"
          type="search"
          autoComplete="off"
          maxLength={SEARCH_QUERY_MAX_LENGTH}
          value={inputValue}
          onChange={(event) => {
            const next = Array.from(event.target.value).slice(0, SEARCH_QUERY_MAX_LENGTH).join('')
            setInputValue(next)
            setOpen(true)
            setActiveIndex(-1)
          }}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onKeyDown={handleKeyDown}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={isDropdownVisible}
          aria-haspopup={mode === 'history' ? 'grid' : 'listbox'}
          aria-controls={isDropdownVisible ? popupId : undefined}
          aria-activedescendant={activeOptionId}
          placeholder={t('header.searchPlaceholder')}
          className="h-full min-w-0 flex-1 bg-transparent px-3.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
        />
        <Button
          type="submit"
          className="h-full rounded-none border-l border-primary/20 px-4 shadow-none"
          aria-label={t('header.searchSubmit')}
        >
          <Search aria-hidden="true" />
        </Button>
      </form>

      {isDropdownVisible && (
        <div className="absolute top-full right-0 left-0 z-50 mt-1.5 max-h-[min(28rem,calc(100dvh-6rem))] overflow-y-auto rounded-lg border border-border bg-card text-popover-foreground shadow-[var(--shadow-overlay)]">
          {mode === 'history' ? (
            <>
              <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
                <p className="text-xs font-semibold text-muted-foreground">
                  {tCatalog('searchBox.recentTitle')}
                </p>
                <button
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    clearSearchHistory()
                    setActiveIndex(-1)
                  }}
                  className="min-h-7 rounded px-1.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  {tCatalog('searchBox.clearAllHistory')}
                </button>
              </div>

              <div
                id={popupId}
                role="grid"
                aria-label={tCatalog('searchBox.recentTitle')}
                className="p-1.5"
              >
                {history.map((keyword, index) => (
                  <div
                    key={keyword}
                    id={`${baseId}-option-${index}`}
                    role="row"
                    aria-selected={safeActiveIndex === index}
                    onMouseEnter={() => setActiveIndex(index)}
                    className={cn(
                      'flex items-center gap-1 rounded-md transition-colors',
                      safeActiveIndex === index ? 'bg-accent text-accent-foreground' : 'hover:bg-muted/70',
                    )}
                  >
                    <div role="gridcell" className="min-w-0 flex-1">
                      <button
                        type="button"
                        tabIndex={-1}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => navigateToSearch(keyword)}
                        className="flex min-h-9 w-full items-center gap-2.5 px-2.5 py-1.5 text-left text-sm"
                      >
                        <Clock aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                        <span className="min-w-0 flex-1 truncate">{keyword}</span>
                      </button>
                    </div>
                    <div role="gridcell" className="shrink-0 pr-1">
                      <button
                        type="button"
                        tabIndex={-1}
                        aria-label={tCatalog('searchBox.removeHistoryItem', { keyword })}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => {
                          removeSearchHistory(keyword)
                          setActiveIndex(-1)
                        }}
                        className="flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                      >
                        <X aria-hidden="true" className="size-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <>
              <div className="border-b border-border px-3 py-2 text-xs font-semibold text-muted-foreground">
                {tCatalog('searchBox.suggestionsTitle')}
              </div>

              {suggestions.isLoading && suggestions.items.length === 0 && (
                <div role="status" aria-busy="true" className="space-y-2 px-3 py-2.5">
                  <span className="sr-only">{tCatalog('searchBox.suggestionsLoading')}</span>
                  {Array.from({ length: 3 }, (_, index) => (
                    <div key={index} className="flex items-center gap-3">
                      <Skeleton className="size-11 shrink-0 rounded-md" />
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <Skeleton className="h-3.5 w-3/4" />
                        <Skeleton className="h-3 w-1/3" />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {suggestions.isError && (
                <p className="px-3 py-3 text-sm text-muted-foreground">
                  {tCatalog('searchBox.suggestionsError')}
                </p>
              )}

              {!suggestions.isLoading && !suggestions.isError && suggestions.items.length === 0 && (
                <p className="px-3 py-3 text-sm text-muted-foreground">
                  {tCatalog('searchBox.suggestionsEmpty', { q: suggestions.query })}
                </p>
              )}

              <ul
                id={popupId}
                role="listbox"
                aria-label={tCatalog('searchBox.suggestionsTitle')}
                className="p-1.5"
              >
                {suggestions.items.map((product, index) => {
                  const imageUrl = productImageUrl(product.images?.[0])
                  const price =
                    product.minPrice === product.maxPrice
                      ? formatVnd(product.minPrice)
                      : tCatalog('common.priceRange', {
                          min: formatVnd(product.minPrice),
                          max: formatVnd(product.maxPrice),
                        })
                  const segments = highlightMatches(product.name, suggestions.query)
                  const isActive = safeActiveIndex === index

                  return (
                    <li
                      key={product.productId}
                      id={`${baseId}-option-${index}`}
                      role="option"
                      aria-selected={isActive}
                      onMouseDown={(event) => event.preventDefault()}
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => navigateToProduct(product)}
                      className={cn(
                        'flex cursor-pointer items-center gap-3 rounded-md px-2.5 py-2 transition-colors',
                        isActive ? 'bg-accent text-accent-foreground' : 'hover:bg-muted/70',
                      )}
                    >
                      <div className="size-11 shrink-0 overflow-hidden rounded-md border border-border/60 bg-muted">
                        {imageUrl ? (
                          <img
                            src={imageUrl}
                            alt=""
                            loading="lazy"
                            decoding="async"
                            className="size-full object-cover"
                          />
                        ) : (
                          <div className="flex size-full items-center justify-center text-muted-foreground">
                            <ImageOff aria-hidden="true" className="size-4" />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-1 text-sm text-foreground">
                          {segments.map((segment, segIndex) =>
                            segment.matched ? (
                              <mark key={segIndex} className="bg-transparent font-semibold text-current">
                                {segment.text}
                              </mark>
                            ) : (
                              <span key={segIndex}>{segment.text}</span>
                            ),
                          )}
                        </p>
                        <p className="mt-0.5 text-xs font-semibold text-foreground tabular-nums">
                          {price}
                        </p>
                      </div>
                    </li>
                  )
                })}

                <li
                  id={`${baseId}-option-${suggestions.items.length}`}
                  role="option"
                  aria-selected={safeActiveIndex === suggestions.items.length}
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseEnter={() => setActiveIndex(suggestions.items.length)}
                  onClick={() => navigateToSearch(suggestions.query)}
                  className={cn(
                    'flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-sm font-medium transition-colors',
                    suggestions.items.length > 0 && 'mt-1 border-t border-border pt-2.5',
                    safeActiveIndex === suggestions.items.length
                      ? 'bg-accent text-accent-foreground'
                      : 'text-primary hover:bg-muted/70',
                  )}
                >
                  <Search aria-hidden="true" className="size-4 shrink-0" />
                  <span className="min-w-0 flex-1 truncate">
                    {tCatalog('searchBox.viewAllResults', { q: suggestions.query })}
                  </span>
                </li>
              </ul>
            </>
          )}
        </div>
      )}
    </div>
  )
}
