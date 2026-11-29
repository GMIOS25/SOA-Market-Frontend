import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"
import { Slot } from "radix-ui"

const buttonVariants = cva(
  // Focus ring theo Brief §7.3: ring-2 xanh + offset 2px (WCAG 2.1 AA, điều hướng bàn phím).
  "soa-btn inline-flex shrink-0 items-center justify-center gap-2 rounded-md text-sm font-medium whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        /** Primary Ops — Seller/Admin: Xác nhận đơn, Duyệt hồ sơ, Lưu cấu hình. */
        default: "soa-btn-step bg-primary text-primary-foreground shadow-[0_1px_2px_rgba(29,78,216,0.2)] hover:bg-primary-hover",
        /** Primary Buy CTA — chỉ 1 hành động mua sắm chính mỗi màn hình (Thêm vào giỏ, Đặt hàng & Thanh toán). */
        cta: "soa-btn-step bg-cta text-cta-foreground shadow-[0_1px_2px_rgba(194,65,12,0.24)] hover:bg-cta-hover",
        destructive: "soa-btn-step bg-destructive text-destructive-foreground shadow-[0_1px_2px_rgba(220,38,38,0.2)] hover:bg-destructive/90",
        /** Destructive ít trọng tâm (Hủy đơn, Khóa gian hàng). */
        "destructive-outline":
          "border border-status-danger-border bg-card text-status-danger-foreground hover:bg-status-danger",
        /** Secondary theo Brief: nền trắng, viền slate-300, hover slate-50. */
        outline:
          "border border-input bg-card text-foreground shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-slate-400 hover:bg-background",
        secondary:
          "border border-input bg-secondary text-secondary-foreground shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-slate-400 hover:bg-background",
        ghost: "hover:bg-muted/80 hover:text-foreground",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-9 px-4 py-2 has-[>svg]:px-3",
        /** CTA: 40px desktop, 44px mobile (tap target ≥ 44px). */
        cta: "h-11 px-6 text-base sm:h-10",
        xs: "h-6 gap-1 rounded-md px-2 text-xs has-[>svg]:px-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-8 gap-1.5 rounded-md px-3 has-[>svg]:px-2.5",
        lg: "h-10 rounded-md px-6 has-[>svg]:px-4",
        icon: "size-9",
        "icon-xs": "size-6 rounded-md [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-8",
        "icon-lg": "size-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
