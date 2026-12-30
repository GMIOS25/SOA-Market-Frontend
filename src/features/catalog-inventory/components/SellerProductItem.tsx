import { Boxes, Check, Copy, Eye, EyeOff, Pencil, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { StatusBadge } from '@/components/ui/status-badge'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { formatNumber, formatVnd } from '@/lib/format'
import type { SellerProductSummaryRow } from '../management-helpers'
import { useCachedCategoryNames } from '../use-category-names'
import { SellerProductThumbnail } from './SellerProductThumbnail'

export type SellerProductItemProps = {
  product: SellerProductSummaryRow
  busy: boolean
  onHide: (row: SellerProductSummaryRow) => void
  onPublish: (row: SellerProductSummaryRow) => void
  onDelete: (row: SellerProductSummaryRow) => void
}

function CompactCopyIdButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 1500)
    return () => clearTimeout(timer)
  }, [copied])

  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
    } catch {
      // Clipboard API requires secure context
    }
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={() => void copy()}
          aria-label={copied ? 'Đã sao chép' : `Sao chép ${label}`}
          className="inline-flex size-6 shrink-0 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {copied ? <Check aria-hidden="true" className="size-3.5 text-status-success-foreground" /> : <Copy aria-hidden="true" className="size-3.5" />}
        </button>
      </TooltipTrigger>
      <TooltipContent>{copied ? 'Đã sao chép' : `Sao chép ${label}`}</TooltipContent>
    </Tooltip>
  )
}

function StockAlertBadges({ product }: { product: SellerProductSummaryRow }) {
  const { t } = useTranslation('catalog')
  return (
    <>
      {product.hasOutOfStock && (
        <span className="inline-flex items-center rounded-full border border-status-danger-border bg-status-danger px-2 py-0.5 text-[11px] font-medium text-status-danger-foreground">
          {product.outOfStockVariantCount > 1
            ? t('sellerProducts.stockBadges.outOfStockMultiple', { count: product.outOfStockVariantCount })
            : t('sellerProducts.stockBadges.outOfStock')}
        </span>
      )}
      {product.hasLowStock && (
        <span className="inline-flex items-center rounded-full border border-status-warning-border bg-status-warning px-2 py-0.5 text-[11px] font-medium text-status-warning-foreground">
          {product.lowStockVariantCount > 1
            ? t('sellerProducts.stockBadges.lowStockMultiple', { count: product.lowStockVariantCount })
            : t('sellerProducts.stockBadges.lowStockSingle', {
                count: formatNumber(product.minActiveAvailable ?? 0),
              })}
        </span>
      )}
    </>
  )
}

function priceRangeLabel(row: SellerProductSummaryRow): string {
  return row.minPrice === row.maxPrice
    ? formatVnd(row.minPrice)
    : `${formatVnd(row.minPrice)} – ${formatVnd(row.maxPrice)}`
}

/** Dòng hiển thị 1 sản phẩm trên `/seller/products` chế độ danh sách (`REQ-QOL-008`, `REQ-QOL-009`, `REQ-QOL-015`). */
export function SellerProductItem({ product, busy, onHide, onPublish, onDelete }: SellerProductItemProps) {
  const { t } = useTranslation('catalog')
  const categoryNames = useCachedCategoryNames(product.categoryId)
  const canPublish =
    product.productStatus === 'DRAFT' || product.productStatus === 'HIDDEN' || product.productStatus === 'REJECTED'

  return (
    <li className="soa-surface flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <SellerProductThumbnail
          imageRef={product.imageRef}
          imageCount={product.imageCount}
          productName={product.productName}
          categoryNames={categoryNames}
          size="md"
        />

        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to={`/products/${product.productId}`}
              className="font-semibold text-foreground hover:text-primary hover:underline"
            >
              {product.productName}
            </Link>
            <StatusBadge status={product.productStatus} />
            <StockAlertBadges product={product} />
            <CompactCopyIdButton value={product.productId} label="ID sản phẩm" />
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span className="font-medium text-foreground tabular-nums">{priceRangeLabel(product)}</span>
            <span>{t('sellerProducts.skuCount', { count: product.variantCount })}</span>
            <span className="tabular-nums">
              {t('sellerProducts.stockSummary', {
                available: formatNumber(product.totalAvailable),
                onHand: formatNumber(product.totalOnHand),
                reserved: formatNumber(product.totalReserved),
              })}
            </span>
          </div>
          <p className="truncate font-mono text-xs text-muted-foreground">{product.skus.join(', ')}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button asChild type="button" size="sm" variant="outline">
          <Link to={`/products/${product.productId}`}>
            <Eye aria-hidden="true" className="size-3.5" />
            {t('sellerProducts.actions.preview')}
          </Link>
        </Button>
        <Button asChild type="button" size="sm" variant="outline">
          <Link to={`/seller/products/${product.productId}/edit`}>
            <Pencil aria-hidden="true" className="size-3.5" />
            {t('sellerProducts.actions.edit')}
          </Link>
        </Button>
        <Button
          asChild
          type="button"
          size="sm"
          variant={product.hasLowStock || product.hasOutOfStock ? 'default' : 'outline'}
        >
          <Link to={`/seller/inventory?productId=${product.productId}`}>
            <Boxes aria-hidden="true" className="size-3.5" />
            {product.hasLowStock || product.hasOutOfStock
              ? t('sellerProducts.actions.restock')
              : t('sellerProducts.actions.inventory')}
          </Link>
        </Button>
        {product.productStatus === 'ACTIVE' && (
          <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => onHide(product)}>
            <EyeOff aria-hidden="true" className="size-3.5" />
            {t('sellerProducts.actions.hide')}
          </Button>
        )}
        {canPublish && (
          <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => onPublish(product)}>
            {t('sellerProducts.actions.publish')}
          </Button>
        )}
        <Button type="button" size="sm" variant="destructive" disabled={busy} onClick={() => onDelete(product)}>
          <Trash2 aria-hidden="true" className="size-3.5" />
          {t('sellerProducts.actions.delete')}
        </Button>
      </div>
    </li>
  )
}

/** Thẻ hiển thị 1 sản phẩm trên `/seller/products` chế độ lưới (`REQ-QOL-008`, `REQ-QOL-009`). */
export function SellerProductCard({ product, busy, onHide, onPublish, onDelete }: SellerProductItemProps) {
  const { t } = useTranslation('catalog')
  const categoryNames = useCachedCategoryNames(product.categoryId)
  const canPublish =
    product.productStatus === 'DRAFT' || product.productStatus === 'HIDDEN' || product.productStatus === 'REJECTED'

  return (
    <li className="soa-surface flex flex-col overflow-hidden">
      <SellerProductThumbnail
        imageRef={product.imageRef}
        imageCount={product.imageCount}
        productName={product.productName}
        categoryNames={categoryNames}
        size="fill"
        className="border-x-0 border-t-0"
      />
      <div className="flex flex-1 flex-col gap-2.5 p-3.5">
        <div className="flex items-start justify-between gap-2">
          <Link
            to={`/products/${product.productId}`}
            className="line-clamp-2 min-h-10 text-sm font-semibold text-foreground hover:text-primary hover:underline"
          >
            {product.productName}
          </Link>
          <CompactCopyIdButton value={product.productId} label="ID sản phẩm" />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <StatusBadge status={product.productStatus} />
          <StockAlertBadges product={product} />
        </div>

        <p className="text-base font-bold text-foreground tabular-nums">{priceRangeLabel(product)}</p>
        <p className="text-xs text-muted-foreground tabular-nums">
          {t('sellerProducts.skuCount', { count: product.variantCount })} ·{' '}
          {t('sellerProducts.stockSummary', {
            available: formatNumber(product.totalAvailable),
            onHand: formatNumber(product.totalOnHand),
            reserved: formatNumber(product.totalReserved),
          })}
        </p>

        <div className="mt-auto flex flex-wrap gap-1.5 border-t border-border pt-3">
          <Button asChild type="button" size="xs" variant="outline">
            <Link to={`/seller/products/${product.productId}/edit`}>
              <Pencil aria-hidden="true" className="size-3" />
              {t('sellerProducts.actions.edit')}
            </Link>
          </Button>
          <Button
            asChild
            type="button"
            size="xs"
            variant={product.hasLowStock || product.hasOutOfStock ? 'default' : 'outline'}
          >
            <Link to={`/seller/inventory?productId=${product.productId}`}>
              <Boxes aria-hidden="true" className="size-3" />
              {product.hasLowStock || product.hasOutOfStock
                ? t('sellerProducts.actions.restock')
                : t('sellerProducts.actions.inventory')}
            </Link>
          </Button>
          {product.productStatus === 'ACTIVE' && (
            <Button type="button" size="xs" variant="outline" disabled={busy} onClick={() => onHide(product)}>
              <EyeOff aria-hidden="true" className="size-3" />
              {t('sellerProducts.actions.hide')}
            </Button>
          )}
          {canPublish && (
            <Button type="button" size="xs" variant="secondary" disabled={busy} onClick={() => onPublish(product)}>
              {t('sellerProducts.actions.publish')}
            </Button>
          )}
          <Button
            type="button"
            size="xs"
            variant="destructive"
            disabled={busy}
            aria-label={`${t('sellerProducts.actions.delete')} ${product.productName}`}
            onClick={() => onDelete(product)}
          >
            <Trash2 aria-hidden="true" className="size-3" />
          </Button>
        </div>
      </div>
    </li>
  )
}
