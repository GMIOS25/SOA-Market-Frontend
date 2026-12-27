import { useEffect, useRef, useState, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

type TableScrollProps = {
  children: ReactNode
  /** Tên vùng cuộn cho trình đọc màn hình; chỉ dùng khi bảng thực sự tràn ngang. */
  label?: string
  /** Bảng có cột cuối ghim phải: không phủ mờ mép phải vì cột đó luôn hiển thị trọn vẹn. */
  stickyEnd?: boolean
  className?: string
}

type ScrollEdges = 'none' | 'start' | 'end' | 'both'

/**
 * Vùng chứa bảng rộng: cuộn ngang khi cần và phủ dần mép trái/phải còn nội dung bị khuất.
 * Khi tràn, vùng này nhận focus để cuộn ngang bằng bàn phím (WCAG 2.1.1).
 */
export function TableScroll({ children, label, stickyEnd = false, className }: TableScrollProps) {
  const ref = useRef<HTMLDivElement>(null)
  const [edges, setEdges] = useState<ScrollEdges>('none')

  // Không có mảng phụ thuộc: đo lại sau mỗi lần render (đổi số dòng, đổi bộ lọc) và khi đổi kích thước.
  useEffect(() => {
    const element = ref.current
    if (!element) return
    const update = () => {
      const start = element.scrollLeft > 1
      const end = element.scrollLeft + element.clientWidth < element.scrollWidth - 1
      const next: ScrollEdges = start && end ? 'both' : start ? 'start' : end ? 'end' : 'none'
      setEdges((prev) => (prev === next ? prev : next))
    }
    update()
    element.addEventListener('scroll', update, { passive: true })
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update)
    observer?.observe(element)
    return () => {
      element.removeEventListener('scroll', update)
      observer?.disconnect()
    }
  })

  const scrollable = edges !== 'none'

  return (
    <div
      ref={ref}
      role={scrollable && label ? 'region' : undefined}
      aria-label={scrollable ? label : undefined}
      tabIndex={scrollable ? 0 : undefined}
      data-scroll-start={edges === 'start' || edges === 'both' ? '' : undefined}
      data-scroll-end={!stickyEnd && (edges === 'end' || edges === 'both') ? '' : undefined}
      className={cn('soa-table-scroll', className)}
    >
      {children}
    </div>
  )
}
