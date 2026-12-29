import { ChevronDown } from 'lucide-react'
import { useState, type CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { cn } from '@/lib/utils'
import type { Category } from '../api'
import { resolveCategoryIcon } from '../category-icons'
import { categoryHref } from '../storefront-helpers'

const rootLinkClass =
  'group/cat flex min-w-0 flex-col items-start gap-3 rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none'
const childLinkClass =
  'flex min-h-6 w-full min-w-0 items-center rounded-sm text-xs text-muted-foreground transition-colors duration-120 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:text-sm'

/** Cây danh mục 2 cấp ở Trang chủ: mỗi danh mục cấp 1 một thẻ kèm icon minh họa, danh mục con là link ra trang tìm kiếm. */
export function CategoryShowcase({ categories }: { categories: Category[] }) {
  const visibleRoots = categories.filter((category) => category.status === 'VISIBLE')
  if (visibleRoots.length === 0) return null

  // Số cột bằng số danh mục (tối đa 2 / 3 / 5 theo màn hình) để lưới không chừa ô trống khi ít danh mục.
  const columns = {
    '--cat-cols-xs': Math.min(visibleRoots.length, 2),
    '--cat-cols-sm': Math.min(visibleRoots.length, 3),
    '--cat-cols': Math.min(visibleRoots.length, 5),
  } as CSSProperties

  return (
    <ul
      style={columns}
      className="grid grid-cols-[repeat(var(--cat-cols-xs),minmax(0,1fr))] gap-3 sm:grid-cols-[repeat(var(--cat-cols-sm),minmax(0,1fr))] sm:gap-4 lg:grid-cols-[repeat(var(--cat-cols),minmax(0,1fr))]"
    >
      {visibleRoots.map((root) => {
        const children = (root.children ?? []).filter((child) => child.status === 'VISIBLE')
        const { icon: Icon, key: iconKey } = resolveCategoryIcon(root)
        return (
          <li key={root.categoryId} className="soa-surface soa-card-interactive flex h-full min-w-0 flex-col p-3.5 sm:p-4">
            <Link to={categoryHref(root.categoryId)} className={cn(rootLinkClass, children.length === 0 && 'flex-1')}>
              <span
                aria-hidden="true"
                data-category-icon={iconKey}
                className="flex size-12 shrink-0 items-center justify-center rounded-xl border border-primary/15 bg-primary-soft text-primary transition-colors duration-150 group-hover/cat:border-primary group-hover/cat:bg-primary group-hover/cat:text-primary-foreground"
              >
                <Icon aria-hidden="true" className="size-6" strokeWidth={1.75} />
              </span>
              <span className="line-clamp-2 min-h-10 w-full min-w-0 break-words text-sm leading-5 font-semibold text-foreground transition-colors duration-150 group-hover/cat:text-primary">
                {root.name}
              </span>
            </Link>
            {children.length > 0 && (
              <ul className="mt-2.5 space-y-0.5 border-t border-border/70 pt-2.5">
                {children.map((child) => (
                  <li key={child.categoryId} className="min-w-0">
                    <Link to={categoryHref(child.categoryId)} className={childLinkClass}>
                      <span className="truncate">{child.name}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </li>
        )
      })}
    </ul>
  )
}

export type CategoryFilterTreeProps = {
  categories: Category[]
  selectedId: string
  onSelect: (categoryId: string) => void
}

function rowClass(active: boolean, className?: string) {
  return cn(
    'inline-flex min-h-9 items-center rounded-md px-3 text-left text-sm transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
    active ? 'bg-primary-soft font-medium text-primary' : 'text-foreground',
    className,
  )
}

/** Danh mục trong bộ lọc tìm kiếm: "Tất cả" + 2 cấp. Chọn danh mục cấp 1 đã gồm cả danh mục con (hợp đồng BE). */
export function CategoryFilterTree({ categories, selectedId, onSelect }: CategoryFilterTreeProps) {
  const { t } = useTranslation('catalog')
  // Ghi đè trạng thái mở/đóng của từng nhánh sau khi người dùng bấm; mặc định mở nhánh đang được chọn.
  const [expandedOverride, setExpandedOverride] = useState<Record<string, boolean>>({})

  return (
    <div role="group" aria-label={t('search.filters.categoryLabel')} className="space-y-1">
      <button type="button" aria-pressed={selectedId === ''} onClick={() => onSelect('')} className={rowClass(selectedId === '')}>
        {t('search.filters.allCategories')}
      </button>
      <ul className="space-y-1">
        {categories.map((root) => {
          const children = root.children ?? []
          const selected = selectedId === root.categoryId
          const childSelected = children.some((child) => child.categoryId === selectedId)
          const expanded = expandedOverride[root.categoryId] ?? (selected || childSelected)
          return (
            <li key={root.categoryId}>
              <div className="flex items-center">
                <button
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onSelect(root.categoryId)}
                  className={rowClass(selected, 'min-w-0 flex-1')}
                >
                  {root.name}
                </button>
                {children.length > 0 && (
                  <button
                    type="button"
                    aria-expanded={expanded}
                    aria-label={
                      expanded
                        ? t('search.filters.collapseCategory', { name: root.name })
                        : t('search.filters.expandCategory', { name: root.name })
                    }
                    onClick={() => setExpandedOverride((prev) => ({ ...prev, [root.categoryId]: !expanded }))}
                    className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    <ChevronDown aria-hidden="true" className={cn('size-4 transition-transform', expanded && 'rotate-180')} />
                  </button>
                )}
              </div>
              {children.length > 0 && (
                <ul hidden={!expanded} className="ml-4 space-y-1 border-l border-border pl-2">
                  {children.map((child) => (
                    <li key={child.categoryId}>
                      <button
                        type="button"
                        aria-pressed={child.categoryId === selectedId}
                        onClick={() => onSelect(child.categoryId)}
                        className={rowClass(child.categoryId === selectedId)}
                      >
                        {child.name}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
