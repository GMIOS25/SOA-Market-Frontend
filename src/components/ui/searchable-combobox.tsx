import { Check, ChevronDown, Loader2, Search, X } from 'lucide-react'
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react'
import { filterLocationOptions, normalizeVietnameseSearch } from '@/lib/vietnam-addresses'
import { cn } from '@/lib/utils'

export type ComboboxOption = {
  value: string
  label: string
  searchText?: string
}

export type SearchableComboboxProps = {
  id?: string
  value: string
  displayValue?: string
  options: readonly ComboboxOption[]
  onValueChange: (value: string) => void
  placeholder: string
  searchPlaceholder?: string
  searchAriaLabel?: string
  clearSearchLabel?: string
  emptyMessage?: string
  disabled?: boolean
  loading?: boolean
  invalid?: boolean
  describedBy?: string
  className?: string
}

/**
 * Selectbox có ô tìm kiếm nhanh (hỗ trợ tiếng Việt có dấu / không dấu) và điều khiển đầy đủ bằng bàn phím.
 * Render dropdown nội bộ (không portal) để giữ nguyên cuộn chuột/chạm mượt và tương thích Escape trong Radix Dialog.
 */
export function SearchableCombobox({
  id,
  value,
  displayValue,
  options,
  onValueChange,
  placeholder,
  searchPlaceholder = 'Gõ để tìm nhanh...',
  searchAriaLabel = 'Tìm kiếm lựa chọn',
  clearSearchLabel = 'Xóa từ khóa tìm kiếm',
  emptyMessage = 'Không tìm thấy kết quả phù hợp',
  disabled = false,
  loading = false,
  invalid = false,
  describedBy,
  className,
}: SearchableComboboxProps) {
  const generatedId = useId()
  const triggerId = id ?? generatedId
  const listboxId = `${triggerId}-listbox`

  const containerRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLUListElement>(null)

  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(-1)
  const [openUpward, setOpenUpward] = useState(false)

  const searchableOptions = useMemo(
    () =>
      options.map((opt) => ({
        option: opt,
        name: opt.label,
        normalizedName: normalizeVietnameseSearch(opt.label),
        searchText: opt.searchText ?? normalizeVietnameseSearch(opt.label),
      })),
    [options],
  )

  const filteredOptions = useMemo(
    () => filterLocationOptions(searchableOptions, query).map((entry) => entry.option),
    [searchableOptions, query],
  )

  const matchedOption = useMemo(
    () => options.find((opt) => opt.value === value),
    [options, value],
  )

  const shownLabel = displayValue ?? matchedOption?.label ?? value
  const isDropdownVisible = open && !disabled

  const safeActiveIndex =
    filteredOptions.length === 0
      ? -1
      : activeIndex >= 0 && activeIndex < filteredOptions.length
        ? activeIndex
        : 0

  const activeOptionId =
    isDropdownVisible && safeActiveIndex >= 0 ? `${listboxId}-opt-${safeActiveIndex}` : undefined

  const closePanel = useCallback((restoreFocus: boolean) => {
    setOpen(false)
    setQuery('')
    setActiveIndex(-1)
    if (restoreFocus) {
      triggerRef.current?.focus()
    }
  }, [])

  const openPanel = useCallback(
    (initialQuery = '', preferLast = false) => {
      if (disabled) return
      const rect = triggerRef.current?.getBoundingClientRect()
      if (rect) {
        const spaceBelow = window.innerHeight - rect.bottom
        const spaceAbove = rect.top
        setOpenUpward(spaceBelow < 240 && spaceAbove > spaceBelow)
      } else {
        setOpenUpward(false)
      }

      const initialFiltered = initialQuery
        ? filterLocationOptions(searchableOptions, initialQuery).map((entry) => entry.option)
        : options
      const selectedIdx = initialQuery
        ? 0
        : initialFiltered.findIndex((opt) => opt.value === value)
      const nextIdx =
        initialFiltered.length === 0
          ? -1
          : preferLast
            ? initialFiltered.length - 1
            : selectedIdx >= 0
              ? selectedIdx
              : 0

      setQuery(initialQuery)
      setActiveIndex(nextIdx)
      setOpen(true)
    },
    [disabled, options, searchableOptions, value],
  )

  const handleSelect = useCallback(
    (option: ComboboxOption) => {
      onValueChange(option.value)
      closePanel(true)
    },
    [closePanel, onValueChange],
  )

  // Focus ô tìm kiếm ngay khi mở dropdown.
  useEffect(() => {
    if (!isDropdownVisible) return
    searchInputRef.current?.focus()
  }, [isDropdownVisible])

  // Cuộn mục đang được tô sáng vào vùng nhìn thấy (bọc optional chaining để tương thích jsdom).
  useEffect(() => {
    if (!isDropdownVisible || safeActiveIndex < 0) return
    const activeEl = listRef.current?.querySelector<HTMLElement>('[data-active="true"]')
    activeEl?.scrollIntoView?.({ block: 'nearest' })
  }, [isDropdownVisible, safeActiveIndex, filteredOptions.length])

  // Đóng dropdown khi bấm ra ngoài hoặc nhấn Escape (capture trên window để chặn trước capture listener của Radix Dialog).
  useEffect(() => {
    if (!isDropdownVisible) return
    const container = containerRef.current

    function handlePointerDown(event: PointerEvent) {
      if (!container?.contains(event.target as Node)) {
        closePanel(false)
      }
    }

    function handleWindowKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        closePanel(true)
      }
    }

    document.addEventListener('pointerdown', handlePointerDown)
    window.addEventListener('keydown', handleWindowKeyDown, { capture: true })
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      window.removeEventListener('keydown', handleWindowKeyDown, { capture: true })
    }
  }, [closePanel, isDropdownVisible])

  function handleTriggerKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (disabled) return
    if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      if (isDropdownVisible) {
        closePanel(false)
      } else {
        openPanel()
      }
      return
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      openPanel('', true)
      return
    }
    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault()
      openPanel(event.key)
    }
  }

  function handleSearchKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      if (filteredOptions.length > 0) {
        setActiveIndex((prev) => (prev < 0 || prev >= filteredOptions.length - 1 ? 0 : prev + 1))
      }
      return
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      if (filteredOptions.length > 0) {
        setActiveIndex((prev) => (prev <= 0 ? filteredOptions.length - 1 : prev - 1))
      }
      return
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      const picked = safeActiveIndex >= 0 ? filteredOptions[safeActiveIndex] : undefined
      if (picked) {
        handleSelect(picked)
      }
      return
    }
    if (event.key === 'Tab' && event.shiftKey) {
      event.preventDefault()
      closePanel(true)
    }
  }

  return (
    <div
      ref={containerRef}
      className={cn('relative', className)}
      onBlur={(event) => {
        if (isDropdownVisible && !event.currentTarget.contains(event.relatedTarget as Node | null)) {
          closePanel(false)
        }
      }}
    >
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={isDropdownVisible}
        aria-controls={isDropdownVisible ? listboxId : undefined}
        aria-invalid={invalid ? 'true' : undefined}
        aria-describedby={describedBy}
        disabled={disabled}
        onClick={() => {
          if (isDropdownVisible) {
            closePanel(false)
          } else {
            openPanel()
          }
        }}
        onKeyDown={handleTriggerKeyDown}
        className={cn(
          'flex h-10 w-full items-center justify-between gap-2 rounded-md border border-input bg-card px-3 text-left text-sm transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground',
          invalid && 'border-destructive',
        )}
      >
        <span className={cn('min-w-0 flex-1 truncate', shownLabel ? 'text-foreground' : 'text-muted-foreground')}>
          {shownLabel || placeholder}
        </span>
        {loading ? (
          <Loader2 aria-hidden="true" className="size-4 shrink-0 animate-spin text-muted-foreground" />
        ) : (
          <ChevronDown
            aria-hidden="true"
            className={cn(
              'size-4 shrink-0 text-muted-foreground transition-transform duration-150',
              isDropdownVisible && 'rotate-180',
            )}
          />
        )}
      </button>

      {isDropdownVisible && (
        <div
          className={cn(
            'absolute right-0 left-0 z-50 w-full overflow-hidden rounded-lg border border-border bg-popover text-popover-foreground shadow-[var(--shadow-overlay)]',
            openUpward ? 'bottom-full mb-1' : 'top-full mt-1',
          )}
        >
          <div className="flex items-center gap-2 border-b border-border bg-card px-2.5 py-2">
            <Search aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              autoComplete="off"
              aria-label={searchAriaLabel}
              aria-autocomplete="list"
              aria-controls={listboxId}
              aria-activedescendant={activeOptionId}
              placeholder={searchPlaceholder}
              onChange={(event) => {
                setQuery(event.target.value)
                setActiveIndex(0)
              }}
              onKeyDown={handleSearchKeyDown}
              className="h-7 min-w-0 flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
            />
            {query.length > 0 && (
              <button
                type="button"
                aria-label={clearSearchLabel}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  setQuery('')
                  setActiveIndex(0)
                  searchInputRef.current?.focus()
                }}
                className="flex size-6 shrink-0 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <X aria-hidden="true" className="size-3.5" />
              </button>
            )}
          </div>

          {filteredOptions.length === 0 ? (
            <p className="px-3 py-4 text-center text-sm text-muted-foreground">{emptyMessage}</p>
          ) : (
            <ul
              ref={listRef}
              id={listboxId}
              role="listbox"
              aria-label={searchAriaLabel}
              className="max-h-56 overflow-y-auto overscroll-contain p-1"
            >
              {filteredOptions.map((option, index) => {
                const isSelected = option.value === value
                const isActive = index === safeActiveIndex
                return (
                  <li
                    key={option.value}
                    id={`${listboxId}-opt-${index}`}
                    role="option"
                    aria-selected={isSelected}
                    data-active={isActive || undefined}
                    onMouseDown={(event) => event.preventDefault()}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => handleSelect(option)}
                    className={cn(
                      'flex min-h-9 cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-sm transition-colors select-none',
                      isActive ? 'bg-accent text-accent-foreground' : 'hover:bg-muted/70',
                      isSelected && 'font-medium',
                    )}
                  >
                    <span className="min-w-0 flex-1 break-words">{option.label}</span>
                    {isSelected && <Check aria-hidden="true" className="size-4 shrink-0 text-primary" />}
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
