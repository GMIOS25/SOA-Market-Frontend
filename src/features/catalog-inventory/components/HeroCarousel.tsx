import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react'
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { cn } from '@/lib/utils'

export type HeroSlide = {
  id: string
  /** Ảnh ≥ 768px (2224×768). */
  desktopSrc: string
  /** Ảnh < 768px (1080×1080) — bố cục dọc để chữ đủ lớn trên điện thoại. */
  mobileSrc: string
  alt: string
  href: string
}

type HeroCarouselProps = {
  slides: HeroSlide[]
  label: string
  /** Thời gian mỗi banner (ms). */
  intervalMs?: number
}

/** Khoảng vuốt tối thiểu (px) để đổi banner; nhỏ hơn thì bật về vị trí cũ. */
const SWIPE_THRESHOLD = 50
/** Kéo quá mức này thì coi là vuốt, không mở link khi thả tay. */
const CLICK_SUPPRESS_DISTANCE = 10

function subscribeMedia(query: string) {
  return (onChange: () => void) => {
    if (typeof window === 'undefined' || !window.matchMedia) return () => {}
    const mql = window.matchMedia(query)
    mql.addEventListener('change', onChange)
    return () => mql.removeEventListener('change', onChange)
  }
}

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'
const subscribeReducedMotion = subscribeMedia(REDUCED_MOTION)

/** Người dùng bật "giảm chuyển động" của hệ điều hành → không tự chạy, không hiệu ứng trượt (WCAG 2.3.3). */
function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(REDUCED_MOTION).matches : false),
    () => false,
  )
}

function subscribeVisibility(onChange: () => void) {
  if (typeof document === 'undefined') return () => {}
  document.addEventListener('visibilitychange', onChange)
  return () => document.removeEventListener('visibilitychange', onChange)
}

/** Tab trình duyệt đang ẩn → dừng tự chuyển để không "nhảy" nhiều banner khi người dùng quay lại. */
function useDocumentVisible(): boolean {
  return useSyncExternalStore(
    subscribeVisibility,
    () => typeof document === 'undefined' || document.visibilityState !== 'hidden',
    () => true,
  )
}

/**
 * Banner hero dạng carousel: tự đổi sau `intervalMs`, vuốt / kéo để đổi, nút trước–sau, chấm chỉ vị trí, phím ←/→.
 * Theo mẫu WAI-ARIA Carousel: tự dừng khi rê chuột / focus, có nút Tạm dừng (WCAG 2.2.2), banner ẩn được `inert`.
 */
export function HeroCarousel({ slides, label, intervalMs = 5000 }: HeroCarouselProps) {
  const { t } = useTranslation('catalog')
  const count = slides.length
  const [index, setIndex] = useState(0)
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const [userPaused, setUserPaused] = useState(false)
  const [dragOffset, setDragOffset] = useState(0)
  const [dragging, setDragging] = useState(false)
  const reducedMotion = usePrefersReducedMotion()
  const documentVisible = useDocumentVisible()
  const drag = useRef<{ id: number; startX: number; startY: number; width: number; horizontal: boolean | null } | null>(null)
  const suppressClick = useRef(false)

  const goTo = useCallback((next: number) => setIndex(((next % count) + count) % count), [count])
  const next = useCallback(() => goTo(index + 1), [goTo, index])
  const prev = useCallback(() => goTo(index - 1), [goTo, index])

  const autoplay = count > 1 && !reducedMotion && !userPaused
  const running = autoplay && !hovered && !focused && !dragging && documentVisible

  // Hẹn giờ gắn với `index`: mỗi lần đổi banner (tự động hay do người dùng) đều đếm lại từ đầu.
  useEffect(() => {
    if (!running) return
    const timer = window.setTimeout(() => setIndex((current) => (current + 1) % count), intervalMs)
    return () => window.clearTimeout(timer)
  }, [running, index, count, intervalMs])

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (count < 2 || (event.pointerType === 'mouse' && event.button !== 0)) return
    drag.current = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      width: event.currentTarget.clientWidth || 1,
      horizontal: null,
    }
    suppressClick.current = false
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const state = drag.current
    if (!state || state.id !== event.pointerId) return
    const dx = event.clientX - state.startX
    const dy = event.clientY - state.startY
    if (state.horizontal === null) {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return
      // Vuốt dọc → để trang cuộn bình thường; vuốt ngang → carousel chạy theo ngón tay.
      state.horizontal = Math.abs(dx) > Math.abs(dy)
      if (!state.horizontal) {
        drag.current = null
        return
      }
      event.currentTarget.setPointerCapture?.(event.pointerId)
      setDragging(true)
    }
    if (Math.abs(dx) > CLICK_SUPPRESS_DISTANCE) suppressClick.current = true
    setDragOffset(dx)
  }

  function endDrag(event: PointerEvent<HTMLDivElement>) {
    const state = drag.current
    if (!state || state.id !== event.pointerId) return
    drag.current = null
    if (state.horizontal) {
      const dx = event.clientX - state.startX
      if (dx <= -SWIPE_THRESHOLD) next()
      else if (dx >= SWIPE_THRESHOLD) prev()
    }
    setDragOffset(0)
    setDragging(false)
  }

  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === 'ArrowRight') {
      event.preventDefault()
      next()
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault()
      prev()
    }
  }

  if (count === 0) return null

  const animate = !dragging && !reducedMotion

  return (
    <div
      role="region"
      aria-roledescription={t('home.hero.roleDescription')}
      aria-label={label}
      className="group/hero relative overflow-hidden rounded-lg border border-[#1E40AF]/25 bg-[#1468DA] shadow-[var(--shadow-rest)]"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false)
      }}
      onKeyDown={onKeyDown}
    >
      <div
        className="aspect-square touch-pan-y overflow-hidden select-none md:aspect-[2224/768]"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onClickCapture={(event) => {
          if (suppressClick.current) {
            event.preventDefault()
            event.stopPropagation()
            suppressClick.current = false
          }
        }}
      >
        <div
          data-testid="hero-track"
          aria-live={running ? 'off' : 'polite'}
          className={cn('flex h-full', animate && 'transition-transform duration-500 ease-out')}
          style={{ transform: `translateX(calc(${-index * 100}% + ${dragOffset}px))` }}
        >
          {slides.map((slide, slideIndex) => {
            const active = slideIndex === index
            return (
              <div
                key={slide.id}
                role="group"
                aria-roledescription={t('home.hero.slideRoleDescription')}
                aria-label={t('home.hero.slideLabel', { index: slideIndex + 1, total: count })}
                aria-hidden={!active}
                inert={!active}
                className="h-full w-full shrink-0"
              >
                <Link
                  to={slide.href}
                  draggable={false}
                  className="block h-full focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none focus-visible:ring-inset"
                >
                  <picture>
                    <source media="(min-width: 768px)" srcSet={slide.desktopSrc} width={2224} height={768} />
                    <img
                      src={slide.mobileSrc}
                      alt={slide.alt}
                      width={1080}
                      height={1080}
                      draggable={false}
                      loading={slideIndex === 0 ? 'eager' : 'lazy'}
                      fetchPriority={slideIndex === 0 ? 'high' : 'auto'}
                      className="size-full object-cover"
                    />
                  </picture>
                </Link>
              </div>
            )
          })}
        </div>
      </div>

      {count > 1 && (
        <>
          <button
            type="button"
            aria-label={t('home.hero.prev')}
            onClick={prev}
            className="absolute top-1/2 left-3 hidden size-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/85 text-[#1E40AF] shadow-md transition-opacity group-hover/hero:opacity-100 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none md:flex md:opacity-0"
          >
            <ChevronLeft aria-hidden="true" className="size-5" />
          </button>
          <button
            type="button"
            aria-label={t('home.hero.next')}
            onClick={next}
            className="absolute top-1/2 right-3 hidden size-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/85 text-[#1E40AF] shadow-md transition-opacity group-hover/hero:opacity-100 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none md:flex md:opacity-0"
          >
            <ChevronRight aria-hidden="true" className="size-5" />
          </button>

          <div className="absolute inset-x-0 bottom-2 flex items-center justify-center gap-1 sm:bottom-3">
            {slides.map((slide, slideIndex) => (
              <button
                key={slide.id}
                type="button"
                aria-label={t('home.hero.goTo', { index: slideIndex + 1 })}
                aria-current={slideIndex === index ? 'true' : undefined}
                onClick={() => goTo(slideIndex)}
                className="flex size-6 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'h-2 rounded-full bg-white shadow transition-all duration-300',
                    slideIndex === index ? 'w-5 opacity-100' : 'w-2 opacity-60',
                  )}
                />
              </button>
            ))}
          </div>

          {!reducedMotion && (
            <button
              type="button"
              aria-label={userPaused ? t('home.hero.play') : t('home.hero.pause')}
              onClick={() => setUserPaused((value) => !value)}
              className="absolute right-2 bottom-2 flex size-7 items-center justify-center rounded-full bg-black/35 text-white focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none sm:right-3 sm:bottom-3"
            >
              {userPaused ? <Play aria-hidden="true" className="size-3.5" /> : <Pause aria-hidden="true" className="size-3.5" />}
            </button>
          )}
        </>
      )}
    </div>
  )
}
