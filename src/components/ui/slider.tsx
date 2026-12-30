import * as React from 'react'
import { cn } from '@/lib/utils'
import { Slider as SliderPrimitive } from 'radix-ui'

export type SliderProps = React.ComponentProps<typeof SliderPrimitive.Root> & {
  /** Nhãn trợ năng (`aria-label`) cho từng đầu trượt theo thứ tự. */
  thumbLabels?: readonly string[]
  /** Chuỗi đọc giá trị (`aria-valuetext`) cho từng đầu trượt theo thứ tự. */
  thumbValueTexts?: readonly (string | undefined)[]
  /** Lớp tùy chỉnh bổ sung cho từng đầu trượt. */
  thumbClassNames?: readonly (string | undefined)[]
}

/** Thanh trượt chuẩn hóa (hỗ trợ 1 hoặc nhiều đầu) dựa trên Radix Slider. */
function Slider({
  className,
  defaultValue,
  value,
  min = 0,
  max = 100,
  thumbLabels,
  thumbValueTexts,
  thumbClassNames,
  ...props
}: SliderProps) {
  const values = Array.isArray(value)
    ? value
    : Array.isArray(defaultValue)
      ? defaultValue
      : [min]
  // Khi hai đầu cùng nằm ở mức trần, nâng lớp xếp chồng của đầu dưới (chỉ số 0) lên trên để vẫn kéo lùi được.
  const isStackedAtMax = values.length === 2 && values[0] === max && values[1] === max

  return (
    <SliderPrimitive.Root
      data-slot="slider"
      min={min}
      max={max}
      value={value}
      defaultValue={defaultValue}
      className={cn(
        "relative flex w-full touch-none items-center select-none data-[disabled]:opacity-50 [&>span:has([data-top-thumb='true'])]:z-20 [&>span:has([role='slider']:focus-visible)]:z-30",
        className,
      )}
      {...props}
    >
      <SliderPrimitive.Track
        data-slot="slider-track"
        className="relative h-1.5 w-full grow overflow-hidden rounded-full bg-slate-200 ring-1 ring-inset ring-slate-300/70"
      >
        <SliderPrimitive.Range data-slot="slider-range" className="absolute h-full bg-primary" />
      </SliderPrimitive.Track>
      {values.map((_, index) => (
        <SliderPrimitive.Thumb
          key={index}
          data-slot="slider-thumb"
          aria-label={thumbLabels?.[index]}
          aria-valuetext={thumbValueTexts?.[index]}
          data-top-thumb={isStackedAtMax && index === 0 ? 'true' : undefined}
          className={cn(
            "relative block size-5 shrink-0 cursor-grab rounded-full border-2 border-primary bg-card shadow-sm transition-[box-shadow,transform,border-color] duration-150 outline-none before:absolute before:-inset-2.5 before:content-[''] hover:border-primary-hover hover:ring-4 hover:ring-primary/15 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 active:cursor-grabbing motion-safe:active:scale-105 disabled:pointer-events-none disabled:opacity-50 max-md:size-6",
            thumbClassNames?.[index],
          )}
        />
      ))}
    </SliderPrimitive.Root>
  )
}

export { Slider }
