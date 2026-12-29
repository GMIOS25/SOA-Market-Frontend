import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CircleCheck, LayoutGrid, List, Package, Plus, RotateCw, Search, TriangleAlert } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import { ApiError } from '@/api/errors'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import {
  apiDeleteProduct,
  apiGetProduct,
  apiHideProduct,
  apiListAllSellerInventory,
  apiUpdateProduct,
  catalogKeys,
} from '../api'
import { SellerProductCard, SellerProductItem } from '../components/SellerProductItem'
import {
  DEFAULT_LOW_STOCK_THRESHOLD,
  groupInventoryByProduct,
  type SellerProductSummaryRow,
} from '../management-helpers'

type StatusFilter = 'ALL' | 'ACTIVE' | 'DRAFT' | 'PENDING_REVIEW' | 'HIDDEN' | 'REJECTED'
type StockFilter = 'ALL' | 'LOW_STOCK' | 'OUT_OF_STOCK'
type ViewMode = 'list' | 'grid'

const STATUS_TABS: readonly StatusFilter[] = ['ALL', 'ACTIVE', 'DRAFT', 'PENDING_REVIEW', 'HIDDEN', 'REJECTED']
const STOCK_TABS: readonly StockFilter[] = ['ALL', 'LOW_STOCK', 'OUT_OF_STOCK']

function parseStatusFilter(raw: string | null): StatusFilter {
  if (raw && (STATUS_TABS as readonly string[]).includes(raw)) return raw as StatusFilter
  return 'ALL'
}

function parseStockFilter(raw: string | null): StockFilter {
  if (raw && (STOCK_TABS as readonly string[]).includes(raw)) return raw as StockFilter
  return 'ALL'
}

function parseViewMode(raw: string | null): ViewMode {
  return raw === 'grid' ? 'grid' : 'list'
}

type Notice =
  | { kind: 'success'; message: string }
  | { kind: 'error'; message: string; isConflict?: boolean }

/** S3 `/seller/products` — quản lý danh sách sản phẩm của nhà bán (FR-PRD-001..003, REQ-QOL-008, REQ-QOL-009). */
export function SellerProductsPage() {
  const { t } = useTranslation('catalog')
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()
  const [deleteTarget, setDeleteTarget] = useState<SellerProductSummaryRow | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)

  const statusFilter = parseStatusFilter(searchParams.get('status'))
  const stockFilter = parseStockFilter(searchParams.get('stock'))
  const viewMode = parseViewMode(searchParams.get('view'))
  const search = searchParams.get('q') ?? ''

  function updateParams(patch: Partial<{ status: StatusFilter; stock: StockFilter; q: string; view: ViewMode }>) {
    const next = new URLSearchParams(searchParams)
    if (patch.status !== undefined) {
      if (patch.status === 'ALL') next.delete('status')
      else next.set('status', patch.status)
    }
    if (patch.stock !== undefined) {
      if (patch.stock === 'ALL') next.delete('stock')
      else next.set('stock', patch.stock)
    }
    if (patch.q !== undefined) {
      if (!patch.q) next.delete('q')
      else next.set('q', patch.q)
    }
    if (patch.view !== undefined) {
      if (patch.view === 'list') next.delete('view')
      else next.set('view', patch.view)
    }
    setSearchParams(next, { replace: true })
  }

  const inventoryQuery = useQuery({
    queryKey: catalogKeys.sellerProductsList,
    queryFn: apiListAllSellerInventory,
  })

  const products = useMemo(
    () => groupInventoryByProduct(inventoryQuery.data ?? [], DEFAULT_LOW_STOCK_THRESHOLD),
    [inventoryQuery.data],
  )

  const statusAndKeywordProducts = useMemo(() => {
    const q = search.trim().toLowerCase()
    return products.filter((item) => {
      if (statusFilter !== 'ALL' && item.productStatus !== statusFilter) return false
      if (!q) return true
      return (
        item.productName.toLowerCase().includes(q) ||
        item.skus.some((sku) => sku.toLowerCase().includes(q))
      )
    })
  }, [products, search, statusFilter])

  const stockCounts = useMemo(() => {
    let lowStock = 0
    let outOfStock = 0
    for (const item of statusAndKeywordProducts) {
      if (item.hasLowStock) lowStock += 1
      if (item.hasOutOfStock) outOfStock += 1
    }
    return { lowStock, outOfStock }
  }, [statusAndKeywordProducts])

  const filtered = useMemo(() => {
    if (stockFilter === 'LOW_STOCK') return statusAndKeywordProducts.filter((item) => item.hasLowStock)
    if (stockFilter === 'OUT_OF_STOCK') return statusAndKeywordProducts.filter((item) => item.hasOutOfStock)
    return statusAndKeywordProducts
  }, [statusAndKeywordProducts, stockFilter])

  async function invalidateCatalog() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: catalogKeys.sellerProductsList }),
      queryClient.invalidateQueries({ queryKey: catalogKeys.sellerInventoryRoot }),
    ])
  }

  function handleMutationError(error: unknown) {
    if (error instanceof ApiError && error.code === 'VERSION_CONFLICT') {
      setNotice({ kind: 'error', message: t('sellerProducts.versionConflict'), isConflict: true })
      void invalidateCatalog()
      return
    }
    setNotice({
      kind: 'error',
      message: error instanceof Error ? error.message : t('sellerProducts.loadError'),
    })
  }

  const hideMutation = useMutation({
    mutationFn: async (row: SellerProductSummaryRow) => {
      const latest = await apiGetProduct(row.productId)
      return apiHideProduct(row.productId, latest.version)
    },
    onSuccess: (updated) => {
      setNotice({ kind: 'success', message: t('sellerProducts.hiddenSuccess', { name: updated.name }) })
      void invalidateCatalog()
    },
    onError: handleMutationError,
  })

  const publishMutation = useMutation({
    mutationFn: async (row: SellerProductSummaryRow) => {
      const latest = await apiGetProduct(row.productId)
      return apiUpdateProduct(row.productId, {
        name: latest.name,
        categoryId: latest.categoryId,
        brand: latest.brand ?? undefined,
        description: latest.description ?? undefined,
        images: latest.images ?? [],
        status: 'ACTIVE',
        version: latest.version,
        variants: (latest.variants ?? []).map((variant) => ({
          variantId: variant.variantId,
          sku: variant.sku,
          price: variant.price,
          weightGram: variant.weightGram,
          attributes: variant.attributes ?? {},
          ...(variant.dimensions ? { dimensions: variant.dimensions } : {}),
        })),
      })
    },
    onSuccess: (updated) => {
      setNotice({ kind: 'success', message: t('sellerProducts.publishedSuccess', { name: updated.name }) })
      void invalidateCatalog()
    },
    onError: handleMutationError,
  })

  const deleteMutation = useMutation({
    mutationFn: async (row: SellerProductSummaryRow) => {
      const latest = await apiGetProduct(row.productId)
      return apiDeleteProduct(row.productId, latest.version)
    },
    onSuccess: (_deleted, row) => {
      setDeleteTarget(null)
      setNotice({ kind: 'success', message: t('sellerProducts.deletedSuccess', { name: row.productName }) })
      void invalidateCatalog()
    },
    onError: (error) => {
      setDeleteTarget(null)
      handleMutationError(error)
    },
  })

  const busy = hideMutation.isPending || publishMutation.isPending || deleteMutation.isPending
  const emptyFilteredMessage =
    stockFilter === 'LOW_STOCK'
      ? t('sellerProducts.emptyLowStockTitle')
      : stockFilter === 'OUT_OF_STOCK'
        ? t('sellerProducts.emptyOutOfStockTitle')
        : t('sellerProducts.emptyFilteredTitle')

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight">{t('sellerProducts.title')}</h1>
          <p className="text-sm text-muted-foreground">{t('sellerProducts.subtitle')}</p>
        </div>
        <Button asChild>
          <Link to="/seller/products/new">
            <Plus aria-hidden="true" className="size-4" />
            {t('sellerProducts.createButton')}
          </Link>
        </Button>
      </header>

      {notice && (
        <div
          role={notice.kind === 'error' ? 'alert' : 'status'}
          className={cn(
            'flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm',
            notice.kind === 'error'
              ? 'border-status-danger-border bg-status-danger text-status-danger-foreground'
              : 'border-status-success-border bg-status-success text-status-success-foreground',
          )}
        >
          <p className="flex items-center gap-2 font-medium">
            {notice.kind === 'error' ? (
              <TriangleAlert aria-hidden="true" className="size-4 shrink-0" />
            ) : (
              <CircleCheck aria-hidden="true" className="size-4 shrink-0" />
            )}
            {notice.message}
          </p>
          {notice.kind === 'error' && notice.isConflict && (
            <Button type="button" size="sm" variant="outline" onClick={() => void inventoryQuery.refetch()}>
              <RotateCw aria-hidden="true" className="size-3.5" />
              {t('sellerProducts.reload')}
            </Button>
          )}
        </div>
      )}

      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label={t('sellerProducts.title')}>
            {STATUS_TABS.map((tab) => {
              const active = statusFilter === tab
              return (
                <Button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  size="sm"
                  variant={active ? 'default' : 'outline'}
                  onClick={() => updateParams({ status: tab })}
                >
                  {t(`sellerProducts.statusTabs.${tab}`)}
                </Button>
              )
            })}
          </div>

          <div className="flex items-center gap-2">
            <label className="relative flex w-full items-center sm:w-64">
              <span className="sr-only">{t('sellerProducts.searchLabel')}</span>
              <Search aria-hidden="true" className="pointer-events-none absolute left-3 size-4 text-muted-foreground" />
              <input
                type="search"
                value={search}
                onChange={(event) => updateParams({ q: event.target.value })}
                placeholder={t('sellerProducts.searchPlaceholder')}
                className="h-9 w-full rounded-md border border-input bg-card pr-3 pl-9 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              />
            </label>
            <div
              role="group"
              aria-label={t('sellerProducts.viewToggleLabel')}
              className="inline-flex shrink-0 rounded-md border border-border bg-card p-0.5"
            >
              <Button
                type="button"
                size="icon-sm"
                variant={viewMode === 'list' ? 'default' : 'ghost'}
                aria-label={t('sellerProducts.viewList')}
                aria-pressed={viewMode === 'list'}
                onClick={() => updateParams({ view: 'list' })}
              >
                <List aria-hidden="true" className="size-4" />
              </Button>
              <Button
                type="button"
                size="icon-sm"
                variant={viewMode === 'grid' ? 'default' : 'ghost'}
                aria-label={t('sellerProducts.viewGrid')}
                aria-pressed={viewMode === 'grid'}
                onClick={() => updateParams({ view: 'grid' })}
              >
                <LayoutGrid aria-hidden="true" className="size-4" />
              </Button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t('sellerProducts.stockFilterLabel')}>
          {STOCK_TABS.map((tab) => {
            const active = stockFilter === tab
            const label =
              tab === 'ALL'
                ? t('sellerProducts.stockTabs.ALL')
                : tab === 'LOW_STOCK'
                  ? t('sellerProducts.stockTabs.LOW_STOCK', { count: stockCounts.lowStock })
                  : t('sellerProducts.stockTabs.OUT_OF_STOCK', { count: stockCounts.outOfStock })
            return (
              <button
                key={tab}
                type="button"
                aria-pressed={active}
                onClick={() => updateParams({ stock: tab })}
                className={cn(
                  'inline-flex h-8 items-center rounded-full border px-3 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                  active
                    ? tab === 'LOW_STOCK'
                      ? 'border-status-warning-border bg-status-warning text-status-warning-foreground'
                      : tab === 'OUT_OF_STOCK'
                        ? 'border-status-danger-border bg-status-danger text-status-danger-foreground'
                        : 'border-primary bg-primary-soft text-primary'
                    : 'border-border bg-card text-muted-foreground hover:text-foreground',
                )}
              >
                {label}
              </button>
            )
          })}
        </div>
      </div>

      {inventoryQuery.isPending && (
        <div className="space-y-3" aria-busy="true">
          <Skeleton className="h-24 w-full rounded-lg" />
          <Skeleton className="h-24 w-full rounded-lg" />
        </div>
      )}

      {inventoryQuery.isError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-status-danger-border bg-status-danger p-4 text-sm text-status-danger-foreground"
        >
          <p>
            {inventoryQuery.error instanceof ApiError && inventoryQuery.error.status === 403
              ? inventoryQuery.error.message
              : inventoryQuery.error instanceof Error
                ? inventoryQuery.error.message
                : t('sellerProducts.loadError')}
          </p>
          <Button type="button" size="sm" variant="outline" onClick={() => void inventoryQuery.refetch()}>
            <RotateCw aria-hidden="true" className="size-3.5" />
            {t('sellerProducts.reload')}
          </Button>
        </div>
      )}

      {!inventoryQuery.isPending && !inventoryQuery.isError && products.length === 0 && (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-border bg-card p-8 text-center">
          <Package aria-hidden="true" className="size-10 text-muted-foreground" />
          <h2 className="text-base font-semibold">{t('sellerProducts.emptyTitle')}</h2>
          <p className="max-w-md text-sm text-muted-foreground">{t('sellerProducts.emptyDescription')}</p>
          <Button asChild size="sm">
            <Link to="/seller/products/new">{t('sellerProducts.createButton')}</Link>
          </Button>
        </div>
      )}

      {!inventoryQuery.isPending && !inventoryQuery.isError && products.length > 0 && filtered.length === 0 && (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-border bg-card p-8 text-center">
          <p className="text-sm font-medium">{emptyFilteredMessage}</p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => updateParams({ status: 'ALL', stock: 'ALL', q: '' })}
          >
            {t('sellerProducts.emptyFilteredReset')}
          </Button>
        </div>
      )}

      {!inventoryQuery.isPending && !inventoryQuery.isError && filtered.length > 0 && (
        <ul
          className={cn(
            viewMode === 'grid'
              ? 'grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
              : 'flex flex-col gap-3',
          )}
        >
          {filtered.map((row) =>
            viewMode === 'grid' ? (
              <SellerProductCard
                key={row.productId}
                product={row}
                busy={busy}
                onHide={(target) => hideMutation.mutate(target)}
                onPublish={(target) => publishMutation.mutate(target)}
                onDelete={(target) => setDeleteTarget(target)}
              />
            ) : (
              <SellerProductItem
                key={row.productId}
                product={row}
                busy={busy}
                onHide={(target) => hideMutation.mutate(target)}
                onPublish={(target) => publishMutation.mutate(target)}
                onDelete={(target) => setDeleteTarget(target)}
              />
            ),
          )}
        </ul>
      )}

      <Dialog open={deleteTarget !== null} onOpenChange={(open) => !open && !deleteMutation.isPending && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('sellerProducts.confirmDeleteTitle')}</DialogTitle>
            <DialogDescription>
              {deleteTarget ? t('sellerProducts.confirmDeleteDesc', { name: deleteTarget.productName }) : ''}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={deleteMutation.isPending}
              onClick={() => setDeleteTarget(null)}
            >
              {t('sellerProducts.cancel')}
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleteMutation.isPending || !deleteTarget}
              onClick={() => {
                if (deleteTarget) deleteMutation.mutate(deleteTarget)
              }}
            >
              {t('sellerProducts.confirmDeleteSubmit')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
