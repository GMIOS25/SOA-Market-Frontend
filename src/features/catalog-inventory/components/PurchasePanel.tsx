import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Check, Loader2, Minus, Plus, ShoppingCart, TriangleAlert, Zap } from 'lucide-react'
import { useEffect, useId, useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useNavigate } from 'react-router'
import { loginPathFor } from '@/app/redirects'
import { ApiError } from '@/api/errors'
import { CopyableId } from '@/components/shared'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Toast } from '@/components/ui/toast'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import {
  apiGetCheckoutSummary,
  apiListAddresses,
  toAddressSnapshot,
} from '@/features/cart-checkout-order/api'
import {
  buildDirectCheckoutPath,
  checkoutSummaryQueryKey,
} from '@/features/cart-checkout-order/direct-checkout'
import { formatNumber, formatVnd } from '@/lib/format'
import { cn } from '@/lib/utils'
import { apiAddCartItem, apiGetProduct, CART_QUERY_KEY, catalogKeys, type Product, type ProductVariant } from '../api'
import { clearBuyNowDraft, readBuyNowDraft, saveBuyNowDraft, type BuyNowDraft } from '../buy-now-draft'
import {
  activeVariants,
  createVariantPicker,
  defaultVariantId,
  findVariant,
  parseMaxAddable,
  pickVariant,
  variantOptions,
  type VariantPicker as VariantPickerModel,
  type VariantSelection,
} from '../storefront-helpers'
import { VariantPicker } from './VariantPicker'

class BuyNowCheckError extends Error {
  readonly code: string
  readonly maxAvailable?: number

  constructor(code: string, message: string, maxAvailable?: number) {
    super(message)
    this.name = 'BuyNowCheckError'
    this.code = code
    this.maxAvailable = maxAvailable
  }
}

function restoreSelection(
  variants: ProductVariant[],
  picker: VariantPickerModel,
  draft: BuyNowDraft | null,
): VariantSelection {
  if (!draft || picker.mode !== 'attributes') return picker.selection
  const next: VariantSelection = { ...picker.selection }
  for (const key of picker.keys) {
    const value = draft.selection[key]
    if (!value) continue
    const options = variantOptions(variants, picker.keys, key, next)
    if (options.some((option) => option.value === value && !option.disabled)) {
      next[key] = value
    }
  }
  return next
}

function restoreVariantId(variants: ProductVariant[], draft: BuyNowDraft | null): string {
  if (draft?.variantId && findVariant(variants, draft.variantId)) return draft.variantId
  return defaultVariantId(variants)
}

function initialDraftQuantity(
  variants: ProductVariant[],
  picker: VariantPickerModel,
  draft: BuyNowDraft | null,
): number {
  if (!draft || draft.quantity < 1) return 1
  const chosen =
    picker.mode === 'list'
      ? findVariant(variants, restoreVariantId(variants, draft))
      : pickVariant(variants, picker, restoreSelection(variants, picker, draft))
  if (chosen && chosen.availableQuantity > 0) {
    return Math.min(draft.quantity, chosen.availableQuantity)
  }
  return draft.quantity
}

type PurchaseFeedback =
  | { kind: 'added'; quantity: number }
  | { kind: 'error'; message: string; error?: ApiError }
  | null

type PurchasePanelProps = {
  product: Product
  isLoggedIn: boolean
  /** Người xem có vai trò BUYER để thêm vào giỏ hoặc mua ngay. */
  canBuy: boolean
  /** Người xem là chủ gian hàng của sản phẩm: xem được nhưng không mua được (BR-SEL-05). */
  isOwner: boolean
  /** Sản phẩm không ACTIVE: chỉ chủ gian hàng xem được, trang không đưa ra nút mua (D9). */
  isPreview: boolean
  /** Đang kiểm tra người xem có phải chủ gian hàng: chặn tạm nút mua để không bấm thẳng vào lỗi 403. */
  checkingOwnership: boolean
}

/** Chọn biến thể, chọn số lượng, mua ngay hoặc thêm vào giỏ hàng (FR-CRT-001, REQ-QOL-006). */
export function PurchasePanel({
  product,
  isLoggedIn,
  canBuy,
  isOwner,
  isPreview,
  checkingOwnership,
}: PurchasePanelProps) {
  const { t } = useTranslation('catalog')
  const queryClient = useQueryClient()
  const location = useLocation()
  const navigate = useNavigate()
  const quantityId = useId()
  const ownShopHintId = useId()

  const variants = useMemo(() => product.variants ?? [], [product.variants])
  const picker = useMemo(() => createVariantPicker(variants), [variants])
  const initialDraft = useMemo(() => readBuyNowDraft(product.productId), [product.productId])

  const [selection, setSelection] = useState<VariantSelection>(() =>
    restoreSelection(variants, picker, initialDraft),
  )
  const [variantId, setVariantId] = useState(() => restoreVariantId(variants, initialDraft))
  const [quantity, setQuantity] = useState(() => initialDraftQuantity(variants, picker, initialDraft))
  // Ô số lượng giữ chuỗi riêng để người mua xóa trắng rồi gõ số mới hoặc nhập vượt tồn để hiện cảnh báo E1.
  const [quantityText, setQuantityText] = useState(() =>
    String(initialDraftQuantity(variants, picker, initialDraft)),
  )
  const [feedback, setFeedback] = useState<PurchaseFeedback>(null)
  const [toastOpen, setToastOpen] = useState(false)
  const [toastQty, setToastQty] = useState(0)

  useEffect(() => {
    if (isLoggedIn && initialDraft) clearBuyNowDraft(product.productId)
  }, [isLoggedIn, initialDraft, product.productId])

  const hasActiveVariants = activeVariants(variants).length > 0
  const variant =
    picker.mode === 'list' ? findVariant(variants, variantId) : pickVariant(variants, picker, selection)
  const available = variant?.availableQuantity ?? 0
  const outOfStock = variant !== null && available <= 0
  const maxQuantity = Math.max(available, 1)
  const safeQuantity = Math.min(Math.max(quantity, 1), maxQuantity)

  const trimmedQty = quantityText.trim()
  const parsedQty = /^\d+$/.test(trimmedQty) ? Math.trunc(Number(trimmedQty)) : null
  const isQuantityValid = parsedQty !== null && Number.isSafeInteger(parsedQty) && parsedQty >= 1
  const exceedsStock = variant !== null && !outOfStock && parsedQty !== null && parsedQty > available

  function clampQuantity(value: number) {
    return Math.min(Math.max(Math.trunc(value) || 1, 1), maxQuantity)
  }

  const addToCart = useMutation({
    mutationFn: ({ variantId, quantity }: { variantId: string; quantity: number }) =>
      apiAddCartItem({ variantId, quantity }),
    onSuccess: (cart, variables) => {
      // Cùng query key với CartPage → trang giỏ thấy ngay món vừa thêm.
      queryClient.setQueryData(CART_QUERY_KEY, cart)
      setFeedback({ kind: 'added', quantity: variables.quantity })
      setToastQty(variables.quantity)
      setToastOpen(true)
    },
    onError: (error) => {
      if (!(error instanceof ApiError)) {
        setFeedback({ kind: 'error', message: t('detail.addErrorFallback') })
        return
      }
      if (error.code === 'INSUFFICIENT_STOCK') {
        // FR-CRT-001 E1: backend nêu số còn thêm được → đưa số lượng về mức đó.
        const maxAddable = parseMaxAddable(error)
        if (maxAddable !== null && maxAddable > 0) {
          setQuantity(maxAddable)
          setQuantityText(String(maxAddable))
        }
      }
      if (error.code === 'ITEM_UNAVAILABLE') {
        // Sản phẩm vừa ngừng bán: tải lại để trang phản ánh trạng thái mới.
        void queryClient.invalidateQueries({ queryKey: catalogKeys.product(product.productId) })
      }
      // SHOP_NOT_ACTIVE giữ nguyên trang: tải lại sẽ ra 404 (gian hàng không ACTIVE thì người mua không xem
      // được sản phẩm) và làm mất thông điệp của backend.
      setFeedback({ kind: 'error', message: error.message, error })
    },
  })

  const buyNowMutation = useMutation({
    mutationFn: async ({
      selectedVariant,
      requestedQuantity,
    }: {
      selectedVariant: ProductVariant
      requestedQuantity: number
    }) => {
      const freshProduct = await apiGetProduct(product.productId)
      queryClient.setQueryData(catalogKeys.product(product.productId), freshProduct)

      if (freshProduct.status !== 'ACTIVE') {
        throw new BuyNowCheckError('ITEM_UNAVAILABLE', t('detail.buyNowUnavailable'))
      }
      const freshVariant = (freshProduct.variants ?? []).find(
        (item) => item.variantId === selectedVariant.variantId && item.isActive,
      )
      if (!freshVariant) {
        throw new BuyNowCheckError('ITEM_UNAVAILABLE', t('detail.buyNowUnavailable'))
      }
      if (freshVariant.availableQuantity <= 0) {
        throw new BuyNowCheckError('OUT_OF_STOCK', t('detail.buyNowOutOfStock'))
      }
      if (requestedQuantity > freshVariant.availableQuantity) {
        throw new BuyNowCheckError(
          'INSUFFICIENT_STOCK',
          t('detail.buyNowExceedsStock', { count: formatNumber(freshVariant.availableQuantity) }),
          freshVariant.availableQuantity,
        )
      }
      if (freshVariant.price !== selectedVariant.price) {
        throw new BuyNowCheckError(
          'PRICE_CHANGED',
          t('detail.buyNowPriceChanged', {
            from: formatVnd(selectedVariant.price),
            to: formatVnd(freshVariant.price),
          }),
        )
      }

      const addressRes = await queryClient
        .fetchQuery({
          queryKey: ['auth', 'addresses'],
          queryFn: apiListAddresses,
          staleTime: 60_000,
        })
        .catch(() => null)
      const addresses = addressRes?.data ?? []
      const defaultAddress = addresses.find((a) => a.isDefault) ?? addresses[0] ?? null
      if (defaultAddress) {
        const directItems = [{ variantId: freshVariant.variantId, quantity: requestedQuantity }]
        const summary = await apiGetCheckoutSummary({
          addressId: defaultAddress.addressId,
          deliveryAddress: toAddressSnapshot(defaultAddress),
          items: directItems,
        })
        queryClient.setQueryData(
          checkoutSummaryQueryKey({
            mode: 'direct',
            items: directItems,
            address: defaultAddress,
          }),
          summary,
        )
      }

      return {
        productId: product.productId,
        variantId: freshVariant.variantId,
        quantity: requestedQuantity,
      }
    },
    onSuccess: (result) => {
      clearBuyNowDraft(product.productId)
      void navigate(buildDirectCheckoutPath(result))
    },
    onError: (error) => {
      if (error instanceof BuyNowCheckError) {
        if (error.maxAvailable !== undefined && error.maxAvailable > 0) {
          setQuantity(error.maxAvailable)
          setQuantityText(String(error.maxAvailable))
        }
        setFeedback({ kind: 'error', message: error.message })
        return
      }
      if (error instanceof ApiError) {
        if (error.status === 404) {
          void queryClient.invalidateQueries({ queryKey: catalogKeys.product(product.productId) })
          setFeedback({ kind: 'error', message: t('detail.buyNowUnavailable'), error })
          return
        }
        if (error.code === 'ITEM_UNAVAILABLE' || error.code === 'INSUFFICIENT_STOCK') {
          void queryClient.invalidateQueries({ queryKey: catalogKeys.product(product.productId) })
        }
        setFeedback({ kind: 'error', message: error.message, error })
        return
      }
      setFeedback({ kind: 'error', message: t('detail.buyNowErrorFallback') })
    },
  })

  const isBusy = addToCart.isPending || buyNowMutation.isPending

  function handleQuantityInput(text: string) {
    setQuantityText(text)
    setFeedback(null)
    const trimmed = text.trim()
    if (/^\d+$/.test(trimmed)) {
      const parsed = Math.trunc(Number(trimmed))
      if (Number.isSafeInteger(parsed) && parsed >= 1) setQuantity(parsed)
    }
  }

  function resetChoice() {
    setQuantity(1)
    setQuantityText('1')
    setFeedback(null)
  }

  function changeQuantity(value: number) {
    const next = clampQuantity(value)
    setQuantity(next)
    setQuantityText(String(next))
    setFeedback(null)
  }

  function redirectGuestToLogin() {
    saveBuyNowDraft(product.productId, {
      variantId: variant?.variantId ?? variantId,
      selection,
      quantity: isQuantityValid ? parsedQty : 1,
    })
    void navigate(loginPathFor(location))
  }

  function handleBuyNowClick() {
    if (isBusy) return
    if (!isLoggedIn) {
      redirectGuestToLogin()
      return
    }
    if (!canBuy || isOwner || checkingOwnership || outOfStock) return
    if (variant === null) {
      setFeedback({ kind: 'error', message: t('detail.buyNowChooseVariant') })
      return
    }
    if (!isQuantityValid) {
      setFeedback({ kind: 'error', message: t('detail.buyNowInvalidQuantity') })
      return
    }
    if (exceedsStock) {
      setFeedback({
        kind: 'error',
        message: t('detail.buyNowExceedsStock', { count: formatNumber(available) }),
      })
      return
    }
    setFeedback(null)
    buyNowMutation.mutate({ selectedVariant: variant, requestedQuantity: parsedQty })
  }

  function handleAddToCartClick() {
    if (isBusy) return
    if (!isLoggedIn) {
      redirectGuestToLogin()
      return
    }
    if (!variant || !canBuy || isOwner || checkingOwnership || outOfStock) return
    if (!isQuantityValid) {
      setFeedback({ kind: 'error', message: t('detail.buyNowInvalidQuantity') })
      return
    }
    if (exceedsStock) {
      setFeedback({
        kind: 'error',
        message: t('detail.buyNowExceedsStock', { count: formatNumber(available) }),
      })
      return
    }
    setFeedback(null)
    addToCart.mutate({ variantId: variant.variantId, quantity: parsedQty })
  }

  const buyNowDisabled = isBusy || outOfStock || (isLoggedIn && (!canBuy || isOwner || checkingOwnership))
  const addToCartDisabled =
    isBusy || outOfStock || (isLoggedIn && (!canBuy || isOwner || checkingOwnership || variant === null))

  let actions: ReactNode = null
  if (!isPreview && hasActiveVariants) {
    const buyNowButton = (
      <Button
        type="button"
        variant="cta"
        size="cta"
        className="w-full sm:w-auto"
        disabled={buyNowDisabled}
        aria-describedby={isOwner ? ownShopHintId : undefined}
        onClick={handleBuyNowClick}
      >
        {buyNowMutation.isPending ? (
          <Loader2 aria-hidden="true" className="animate-spin" />
        ) : (
          <Zap aria-hidden="true" />
        )}
        {buyNowMutation.isPending ? t('detail.buyingNow') : t('detail.buyNow')}
      </Button>
    )

    const addToCartButton = (
      <Button
        type="button"
        variant="outline"
        size="cta"
        className="w-full sm:w-auto"
        disabled={addToCartDisabled}
        onClick={handleAddToCartClick}
      >
        {addToCart.isPending ? (
          <Loader2 aria-hidden="true" className="animate-spin" />
        ) : (
          <ShoppingCart aria-hidden="true" />
        )}
        {addToCart.isPending ? t('detail.adding') : t('detail.addToCart')}
      </Button>
    )

    actions = (
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        {isOwner ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <span tabIndex={0} className="inline-flex w-full sm:w-auto">
                {buyNowButton}
              </span>
            </TooltipTrigger>
            <TooltipContent>{t('detail.ownShopTooltip')}</TooltipContent>
          </Tooltip>
        ) : (
          buyNowButton
        )}
        {addToCartButton}
      </div>
    )
  }

  let hint: ReactNode
  if (!hasActiveVariants) {
    // Ô chọn biến thể đã nói rõ sản phẩm không còn biến thể nào đang bán.
    hint = null
  } else if (isOwner) {
    hint = (
      <p id={ownShopHintId} className="text-sm text-muted-foreground">
        {t('detail.ownShopBlocked')}
      </p>
    )
  } else if (isLoggedIn && !canBuy) {
    hint = <p className="text-sm text-muted-foreground">{t('detail.buyerRoleRequired')}</p>
  } else if (variant === null) {
    hint = <p className="text-sm text-muted-foreground">{t('detail.chooseVariantHint')}</p>
  } else if (outOfStock) {
    hint = (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-status-danger-border bg-status-danger px-2.5 py-0.5 text-xs font-medium text-status-danger-foreground">
        <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
        {t('detail.outOfStockBadge')}
      </span>
    )
  } else {
    hint = (
      <p className="text-sm text-muted-foreground tabular-nums">
        {t('detail.available', { count: formatNumber(available) })}
      </p>
    )
  }

  const priceText = variant
    ? formatVnd(variant.price)
    : product.minPrice === product.maxPrice
      ? formatVnd(product.minPrice)
      : t('common.priceRange', { min: formatVnd(product.minPrice), max: formatVnd(product.maxPrice) })
  const stepperDisabled = variant === null || outOfStock || isBusy

  return (
    <div className="space-y-4">
      <VariantPicker
        variants={variants}
        picker={picker}
        selection={selection}
        variantId={variantId}
        onSelectionChange={(next) => {
          setSelection(next)
          resetChoice()
        }}
        onVariantIdChange={(next) => {
          setVariantId(next)
          resetChoice()
        }}
      />

      <div className="rounded-lg border border-border/80 bg-background/80 px-4 py-3">
        <p
          className={cn(
            'font-bold tabular-nums',
            variant ? 'text-2xl text-price sm:text-3xl' : 'text-lg text-foreground',
          )}
        >
          {priceText}
        </p>
      </div>

      {hasActiveVariants && (
        <div className="space-y-1.5">
          <Label htmlFor={quantityId}>{t('detail.quantityLabel')}</Label>
          <div className="inline-flex h-10 items-center overflow-hidden rounded-md border border-input bg-card">
            <button
              type="button"
              aria-label={t('detail.decreaseQuantity')}
              disabled={stepperDisabled || safeQuantity <= 1}
              onClick={() => changeQuantity(safeQuantity - 1)}
              className="inline-flex h-full w-10 items-center justify-center text-foreground transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset disabled:pointer-events-none disabled:opacity-40"
            >
              <Minus aria-hidden="true" className="size-4" />
            </button>
            <input
              id={quantityId}
              type="number"
              inputMode="numeric"
              min={1}
              max={maxQuantity}
              value={quantityText}
              disabled={stepperDisabled}
              onChange={(event) => handleQuantityInput(event.target.value)}
              onBlur={() => {
                if (!/^\d+$/.test(quantityText.trim()) || Number(quantityText.trim()) < 1) {
                  setQuantityText(String(Math.max(quantity, 1)))
                }
              }}
              className="h-full w-14 border-x border-input bg-transparent text-center text-sm font-medium tabular-nums focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset"
            />
            <button
              type="button"
              aria-label={t('detail.increaseQuantity')}
              disabled={stepperDisabled || safeQuantity >= maxQuantity}
              onClick={() => changeQuantity(safeQuantity + 1)}
              className="inline-flex h-full w-10 items-center justify-center text-foreground transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset disabled:pointer-events-none disabled:opacity-40"
            >
              <Plus aria-hidden="true" className="size-4" />
            </button>
          </div>
        </div>
      )}

      <div className="space-y-2.5">
        {actions}
        {hint}
        {!isLoggedIn && hasActiveVariants && !isPreview && (
          <p className="text-xs text-muted-foreground">{t('detail.guestBuyHint')}</p>
        )}
      </div>

      {feedback?.kind === 'error' && (
        <div
          role="alert"
          className="space-y-1 rounded-md border border-status-danger-border bg-status-danger p-3 text-sm text-status-danger-foreground"
        >
          <p className="flex items-start gap-2 font-medium">
            <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span>{feedback.message}</span>
          </p>
          {feedback.error?.correlationId && (
            <p className="flex items-center gap-1 text-xs">
              {t('detail.correlationId')}:
              <CopyableId value={feedback.error.correlationId} label={t('detail.correlationId')} />
            </p>
          )}
        </div>
      )}

      <Toast
        open={toastOpen}
        onOpenChange={setToastOpen}
        variant="success"
        duration={4000}
        icon={<Check aria-hidden="true" className="size-4" />}
        title={t('detail.addedToastTitle', { name: product.name, count: toastQty })}
        description={t('detail.added', { count: toastQty })}
        action={
          <Link
            to="/cart"
            onClick={() => setToastOpen(false)}
            className="inline-flex text-xs font-semibold underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            {t('detail.viewCart')}
          </Link>
        }
      />
    </div>
  )
}
