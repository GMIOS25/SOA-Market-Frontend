import { Info } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

/** Nút "i" giải thích số đang giữ chỗ: chỉ tính đơn chưa thanh toán, nên về 0 sau khi đơn được thanh toán. */
export function ReservedStockHint({ className }: { className?: string }) {
  const { t } = useTranslation('catalog')

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={t('sellerProducts.stockReservedHintLabel')}
          className={cn(
            'inline-flex size-6 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
            className,
          )}
        >
          <Info aria-hidden="true" className="size-3.5" />
        </button>
      </TooltipTrigger>
      <TooltipContent className="max-w-72 text-left font-normal">
        {t('sellerProducts.stockReservedHint')}
      </TooltipContent>
    </Tooltip>
  )
}
