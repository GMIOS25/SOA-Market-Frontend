import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Boxes, ChevronLeft, ChevronRight, CircleCheck, HelpCircle, RotateCw, Search, TriangleAlert, X } from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'
import { ApiError } from '@/api/errors'
import { CopyableId } from '@/components/shared'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { StatusBadge } from '@/components/ui/status-badge'
import { TableScroll } from '@/components/ui/table-scroll'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { formatNumber, formatVnd } from '@/lib/format'
import { cn } from '@/lib/utils'
import {
  apiListSellerInventory,
  apiUpdateVariantStock,
  catalogKeys,
  type SellerInventoryEntry,
} from '../api'
import { textFieldClass } from '../components/form-field'
import { SellerProductThumbnail } from '../components/SellerProductThumbnail'
import { formatAttributesText } from '../management-helpers'

const PAGE_SIZE = 20
type StockFilter = 'ALL' | 'LOW_STOCK' | 'OUT_OF_STOCK'
const STOCK_FILTERS: StockFilter[] = ['ALL', 'LOW_STOCK', 'OUT_OF_STOCK']

function parseStockFilter(raw: string | null): StockFilter {
  return raw === 'LOW_STOCK' || raw === 'OUT_OF_STOCK' ? raw : 'ALL'
}

/** S4 `/seller/inventory` — tồn vật lý (`onHand`), giữ chỗ (`reserved`), khả dụng (`available`) (FR-PRD-007, REQ-QOL-015). */
export function SellerInventoryPage() {
  const { t } = useTranslation('catalog')
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()
  const productId = searchParams.get('productId')?.trim() || ''
  const appliedQ = (searchParams.get('q') ?? '').trim()
  const stockFilter = parseStockFilter(searchParams.get('stock'))
  const page = Math.max(1, Number(searchParams.get('page') ?? 1) || 1)
  const fieldId = useId()
  const [searchInput, setSearchInput] = useState(appliedQ)

  const inventoryQuery = useQuery({
    queryKey: catalogKeys.sellerInventory({
      page,
      pageSize: PAGE_SIZE,
      productId: productId || undefined,
      q: appliedQ || undefined,
      stockStatus: stockFilter === 'ALL' ? undefined : stockFilter,
    }),
    queryFn: () =>
      apiListSellerInventory({
        page,
        pageSize: PAGE_SIZE,
        productId: productId || undefined,
        q: appliedQ || undefined,
        stockStatus: stockFilter === 'ALL' ? undefined : stockFilter,
      }),
  })

  const [editing, setEditing] = useState<SellerInventoryEntry | null>(null)
  const [onHandInput, setOnHandInput] = useState('')
  const [reasonInput, setReasonInput] = useState('')
  const [dialogError, setDialogError] = useState<{ message: string; isConflict?: boolean } | null>(null)
  const [successNotice, setSuccessNotice] = useState('')

  function openEdit(entry: SellerInventoryEntry) {
    setEditing(entry)
    setOnHandInput(String(entry.onHand))
    setReasonInput('')
    setDialogError(null)
  }

  const updateMutation = useMutation({
    mutationFn: ({ variantId, onHand, version, reason }: { variantId: string; onHand: number; version: number; reason?: string }) =>
      apiUpdateVariantStock(variantId, {
        onHand,
        version,
        ...(reason?.trim() ? { reason: reason.trim() } : {}),
      }),
    onSuccess: async (res) => {
      const sku = editing?.sku ?? res.variantId
      setEditing(null)
      setSuccessNotice(t('sellerInventory.updatedSuccess', { sku, available: formatNumber(res.available) }))
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: catalogKeys.sellerInventoryRoot }),
        queryClient.invalidateQueries({ queryKey: catalogKeys.sellerProductsList }),
      ])
    },
    onError: (error) => {
      if (error instanceof ApiError && error.code === 'VERSION_CONFLICT') {
        setDialogError({ message: t('sellerInventory.versionConflict'), isConflict: true })
        return
      }
      setDialogError({ message: error instanceof Error ? error.message : t('sellerInventory.loadError') })
    },
  })

  function handleSaveStock(event: FormEvent) {
    event.preventDefault()
    if (!editing) return
    setDialogError(null)
    const parsed = Number(onHandInput)
    if (!Number.isInteger(parsed) || parsed < 0 || parsed < editing.reserved) {
      setDialogError({ message: t('sellerInventory.minReservedError', { reserved: editing.reserved }) })
      return
    }
    updateMutation.mutate({
      variantId: editing.variantId,
      onHand: parsed,
      version: editing.version,
      reason: reasonInput,
    })
  }

  async function reloadInDialog() {
    const res = await inventoryQuery.refetch()
    if (!editing || !res.data?.data) return
    const fresh = res.data.data.find((row) => row.variantId === editing.variantId)
    if (fresh) {
      setEditing(fresh)
      setOnHandInput(String(fresh.onHand))
      setDialogError(null)
    }
  }

  const entries = inventoryQuery.data?.data ?? []
  const pagination = inventoryQuery.data?.pagination

  function goToPage(nextPage: number) {
    const next = new URLSearchParams(searchParams)
    if (nextPage <= 1) next.delete('page')
    else next.set('page', String(nextPage))
    setSearchParams(next)
  }

  function clearProductFilter() {
    const next = new URLSearchParams(searchParams)
    next.delete('productId')
    next.delete('page')
    setSearchParams(next)
  }

  function handleSearchSubmit(event: FormEvent) {
    event.preventDefault()
    const trimmed = searchInput.trim()
    const next = new URLSearchParams(searchParams)
    if (trimmed) next.set('q', trimmed)
    else next.delete('q')
    next.delete('page')
    setSearchParams(next)
  }

  function handleStockFilterChange(nextFilter: StockFilter) {
    const next = new URLSearchParams(searchParams)
    if (nextFilter === 'ALL') next.delete('stock')
    else next.set('stock', nextFilter)
    next.delete('page')
    setSearchParams(next)
  }

  const hasFilters = Boolean(productId || appliedQ || stockFilter !== 'ALL')

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight">{t('sellerInventory.title')}</h1>
          <p className="text-sm text-muted-foreground">{t('sellerInventory.subtitle')}</p>
        </div>
        {productId && (
          <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-1.5 text-xs">
            <span>{t('sellerInventory.filterProductLabel')}:</span>
            <CopyableId value={productId} label="Product" />
            <Button type="button" size="sm" variant="ghost" onClick={clearProductFilter}>
              <X aria-hidden="true" className="size-3.5" />
              {t('sellerInventory.clearFilter')}
            </Button>
          </div>
        )}
      </div>

      <section className="flex flex-col gap-3 rounded-lg border border-border bg-card p-3.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <form onSubmit={handleSearchSubmit} className="flex w-full max-w-md items-center gap-2">
          <div className="relative flex-1">
            <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder={t('sellerInventory.searchPlaceholder')}
              aria-label={t('sellerInventory.searchPlaceholder')}
              className="h-9 w-full rounded-md border border-input bg-background pr-8 pl-9 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            />
            {searchInput && (
              <button
                type="button"
                aria-label={t('sellerInventory.clearFilter')}
                onClick={() => {
                  setSearchInput('')
                  const next = new URLSearchParams(searchParams)
                  next.delete('q')
                  next.delete('page')
                  setSearchParams(next)
                }}
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:bg-muted"
              >
                <X aria-hidden="true" className="size-3.5" />
              </button>
            )}
          </div>
          <Button type="submit" size="sm" variant="outline">
            {t('sellerInventory.searchSubmit')}
          </Button>
        </form>

        <div role="group" aria-label={t('sellerProducts.stockFilterLabel')} className="flex flex-wrap gap-1.5">
          {STOCK_FILTERS.map((filter) => {
            const active = stockFilter === filter
            return (
              <button
                key={filter}
                type="button"
                aria-pressed={active}
                onClick={() => handleStockFilterChange(filter)}
                className={cn(
                  'inline-flex h-8 items-center rounded-full border px-3 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                  active
                    ? 'border-primary bg-primary-soft text-primary'
                    : 'border-border bg-background text-muted-foreground hover:text-foreground',
                )}
              >
                {t(`sellerInventory.stockTabs.${filter}`)}
              </button>
            )
          })}
        </div>
      </section>

      {successNotice && (
        <div role="status" className="flex items-center gap-2 rounded-lg border border-status-success-border bg-status-success px-4 py-3 text-sm font-medium text-status-success-foreground">
          <CircleCheck aria-hidden="true" className="size-4 shrink-0" />
          {successNotice}
        </div>
      )}

      {inventoryQuery.isPending && (
        <div className="space-y-3" aria-busy="true">
          <Skeleton className="h-16 w-full rounded-lg" />
          <Skeleton className="h-16 w-full rounded-lg" />
        </div>
      )}

      {inventoryQuery.isError && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-lg border border-status-danger-border bg-status-danger p-4 text-sm text-status-danger-foreground">
          <p>{inventoryQuery.error instanceof Error ? inventoryQuery.error.message : t('sellerInventory.loadError')}</p>
          <Button type="button" size="sm" variant="outline" onClick={() => void inventoryQuery.refetch()}>
            <RotateCw aria-hidden="true" className="size-3.5" />
            {t('sellerProducts.reload')}
          </Button>
        </div>
      )}

      {!inventoryQuery.isPending && !inventoryQuery.isError && entries.length === 0 && (
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border bg-card p-8 text-center">
          <Boxes aria-hidden="true" className="size-10 text-muted-foreground" />
          <h2 className="text-base font-semibold">{hasFilters ? t('sellerInventory.emptyFilteredTitle') : t('sellerInventory.emptyTitle')}</h2>
          <p className="text-sm text-muted-foreground">{hasFilters ? t('sellerInventory.emptyFilteredDesc') : t('sellerInventory.emptyDescription')}</p>
          {hasFilters && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setSearchInput('')
                setSearchParams(new URLSearchParams())
              }}
            >
              {t('sellerProducts.emptyFilteredReset')}
            </Button>
          )}
        </div>
      )}

      {!inventoryQuery.isPending && !inventoryQuery.isError && entries.length > 0 && (
        <TableScroll stickyEnd label={t('sellerInventory.tableLabel')} className="rounded-lg border border-border bg-card">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-muted/40 text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">{t('sellerInventory.columns.productSku')}</th>
                <th className="px-4 py-3 font-medium">{t('sellerInventory.columns.price')}</th>
                <th className="px-4 py-3 text-right font-medium">{t('sellerInventory.columns.onHand')}</th>
                <th className="px-4 py-3 text-right font-medium">
                  <span className="inline-flex items-center justify-end gap-1">
                    {t('sellerInventory.columns.reserved')}
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          aria-label={t('sellerInventory.stockTooltipAria')}
                          className="rounded-full text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                        >
                          <HelpCircle aria-hidden="true" className="size-3.5" />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent className="max-w-xs text-left leading-relaxed">
                        {t('sellerInventory.stockTooltip')}
                      </TooltipContent>
                    </Tooltip>
                  </span>
                </th>
                <th className="px-4 py-3 text-right font-medium">{t('sellerInventory.columns.available')}</th>
                <th className="soa-sticky-col soa-th-muted px-4 py-3 text-right font-medium">
                  {t('sellerInventory.columns.actions')}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {entries.map((entry) => {
                const attrs = formatAttributesText(entry.attributes)
                return (
                  <tr key={entry.variantId} className="group hover:bg-muted/20">
                    <td className="min-w-56 px-4 py-3">
                      <div className="flex items-start gap-3">
                        <SellerProductThumbnail
                          imageRef={entry.imageRef}
                          imageCount={entry.imageCount}
                          productName={entry.productName}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-medium text-foreground">{entry.productName}</span>
                            <StatusBadge status={entry.productStatus} />
                          </div>
                          <p className="mt-0.5 font-mono text-xs text-muted-foreground">
                            {entry.sku}
                            {attrs ? ` · ${attrs}` : ''}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap tabular-nums">{formatVnd(entry.price)}</td>
                    <td className="px-4 py-3 text-right font-medium tabular-nums">{formatNumber(entry.onHand)}</td>
                    <td className="px-4 py-3 text-right text-muted-foreground tabular-nums">{formatNumber(entry.reserved)}</td>
                    <td className={`px-4 py-3 text-right font-semibold tabular-nums ${entry.available === 0 ? 'text-status-danger-foreground' : 'text-status-success-foreground'}`}>
                      {formatNumber(entry.available)}
                    </td>
                    <td className="soa-sticky-col bg-card px-4 py-3 text-right group-hover:bg-muted/20">
                      <Button type="button" size="sm" variant="outline" onClick={() => openEdit(entry)}>
                        {t('sellerInventory.updateButton')}
                      </Button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </TableScroll>
      )}

      {pagination && pagination.totalPages > 1 && (
        <div className="flex items-center justify-end gap-2 text-xs text-muted-foreground">
          <Button type="button" size="sm" variant="outline" disabled={page <= 1} onClick={() => goToPage(page - 1)}>
            <ChevronLeft aria-hidden="true" className="size-4" />
          </Button>
          <span className="tabular-nums">
            {pagination.page} / {pagination.totalPages}
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={page >= pagination.totalPages}
            onClick={() => goToPage(page + 1)}
          >
            <ChevronRight aria-hidden="true" className="size-4" />
          </Button>
        </div>
      )}

      <Dialog open={editing !== null} onOpenChange={(open) => !open && !updateMutation.isPending && setEditing(null)}>
        <DialogContent>
          <form onSubmit={(event) => handleSaveStock(event)} noValidate className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>{t('sellerInventory.dialogTitle')}</DialogTitle>
              <DialogDescription>
                {editing ? t('sellerInventory.dialogDesc', { sku: editing.sku, reserved: editing.reserved }) : ''}
              </DialogDescription>
            </DialogHeader>

            {dialogError && (
              <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-status-danger-border bg-status-danger p-3 text-sm text-status-danger-foreground">
                <p className="flex items-center gap-2">
                  <TriangleAlert aria-hidden="true" className="size-4 shrink-0" />
                  {dialogError.message}
                </p>
                {dialogError.isConflict && (
                  <Button type="button" size="sm" variant="outline" onClick={() => void reloadInDialog()}>
                    <RotateCw aria-hidden="true" className="size-3.5" />
                    {t('sellerInventory.reloadLatest')}
                  </Button>
                )}
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor={`${fieldId}-onhand`}>{t('sellerInventory.newOnHandLabel')}</Label>
              <input
                id={`${fieldId}-onhand`}
                type="number"
                min={editing?.reserved ?? 0}
                value={onHandInput}
                onChange={(event) => setOnHandInput(event.target.value)}
                className={textFieldClass}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor={`${fieldId}-reason`}>{t('sellerInventory.reasonLabel')}</Label>
              <input
                id={`${fieldId}-reason`}
                type="text"
                maxLength={500}
                value={reasonInput}
                onChange={(event) => setReasonInput(event.target.value)}
                placeholder={t('sellerInventory.reasonPlaceholder')}
                className={textFieldClass}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" disabled={updateMutation.isPending} onClick={() => setEditing(null)}>
                {t('sellerInventory.cancel')}
              </Button>
              <Button type="submit" disabled={updateMutation.isPending}>
                {updateMutation.isPending ? t('sellerInventory.savingStock') : t('sellerInventory.saveStock')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
