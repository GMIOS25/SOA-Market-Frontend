// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import '@/lib/i18n'
import { HeroCarousel, type HeroSlide } from './components/HeroCarousel'

const SLIDES: HeroSlide[] = [
  { id: 'a', desktopSrc: '/d/a.jpg', mobileSrc: '/m/a.jpg', alt: 'Banner A', href: '/products' },
  { id: 'b', desktopSrc: '/d/b.jpg', mobileSrc: '/m/b.jpg', alt: 'Banner B', href: '/products?sort=popular' },
  { id: 'c', desktopSrc: '/d/c.jpg', mobileSrc: '/m/c.jpg', alt: 'Banner C', href: '/products' },
]

function setup(options: { reducedMotion?: boolean } = {}) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: Boolean(options.reducedMotion) && query.includes('reduce'),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  )
  return render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route path="/" element={<HeroCarousel label="Banner khuyến mãi" slides={SLIDES} intervalMs={5000} />} />
        <Route path="/products" element={<p>TRANG SẢN PHẨM</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

const region = () => screen.getByRole('region', { name: 'Banner khuyến mãi' })
const slideGroups = () => within(region()).getAllByRole('group', { hidden: true })
/** Banner đang hiển thị = group duy nhất không bị aria-hidden. */
const activeIndex = () => slideGroups().findIndex((group) => group.getAttribute('aria-hidden') !== 'true')
const viewport = () => screen.getByTestId('hero-track').parentElement!

function swipe(fromX: number, toX: number, dy = 0) {
  const el = viewport()
  fireEvent.pointerDown(el, { pointerId: 1, clientX: fromX, clientY: 100, button: 0, pointerType: 'touch' })
  fireEvent.pointerMove(el, { pointerId: 1, clientX: (fromX + toX) / 2, clientY: 100 + dy / 2, pointerType: 'touch' })
  fireEvent.pointerMove(el, { pointerId: 1, clientX: toX, clientY: 100 + dy, pointerType: 'touch' })
  fireEvent.pointerUp(el, { pointerId: 1, clientX: toX, clientY: 100 + dy, pointerType: 'touch' })
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' })
})

describe('HeroCarousel', () => {
  it('renders every slide with a desktop <source> and a mobile <img>; only the first is active', () => {
    setup()
    expect(slideGroups()).toHaveLength(3)
    expect(activeIndex()).toBe(0)
    expect(slideGroups()[1]!.hasAttribute('inert')).toBe(true)

    const img = screen.getByAltText('Banner A')
    expect(img.getAttribute('src')).toBe('/m/a.jpg')
    expect(img.getAttribute('loading')).toBe('eager')
    const source = img.parentElement!.querySelector('source')!
    expect(source.getAttribute('media')).toBe('(min-width: 768px)')
    expect(source.getAttribute('srcset')).toBe('/d/a.jpg')
    expect(screen.getByAltText('Banner B').getAttribute('loading')).toBe('lazy')
  })

  it('advances automatically after the interval and wraps around', () => {
    setup()
    act(() => vi.advanceTimersByTime(5000))
    expect(activeIndex()).toBe(1)
    act(() => vi.advanceTimersByTime(5000))
    expect(activeIndex()).toBe(2)
    act(() => vi.advanceTimersByTime(5000))
    expect(activeIndex()).toBe(0)
  })

  it('pauses while hovered and resumes on leave', () => {
    setup()
    fireEvent.mouseEnter(region())
    act(() => vi.advanceTimersByTime(12_000))
    expect(activeIndex()).toBe(0)
    fireEvent.mouseLeave(region())
    act(() => vi.advanceTimersByTime(5000))
    expect(activeIndex()).toBe(1)
  })

  it('the pause button stops autoplay (WCAG 2.2.2) and toggles to play', () => {
    setup()
    fireEvent.click(screen.getByRole('button', { name: 'Tạm dừng tự chuyển banner' }))
    act(() => vi.advanceTimersByTime(15_000))
    expect(activeIndex()).toBe(0)
    expect(screen.getByRole('button', { name: 'Tiếp tục tự chuyển banner' })).toBeTruthy()
  })

  it('does not autoplay and hides the pause button when the user prefers reduced motion', () => {
    setup({ reducedMotion: true })
    act(() => vi.advanceTimersByTime(15_000))
    expect(activeIndex()).toBe(0)
    expect(screen.queryByRole('button', { name: /tự chuyển banner/ })).toBeNull()
  })

  it('does not advance while the browser tab is hidden', () => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' })
    setup()
    act(() => vi.advanceTimersByTime(15_000))
    expect(activeIndex()).toBe(0)
  })

  it('swiping left / right changes slide; a short swipe snaps back; swiping right on the first wraps to the last', () => {
    setup()
    swipe(300, 200)
    expect(activeIndex()).toBe(1)
    swipe(300, 270)
    expect(activeIndex()).toBe(1)
    swipe(200, 300)
    expect(activeIndex()).toBe(0)
    swipe(200, 300)
    expect(activeIndex()).toBe(2)
  })

  it('a vertical swipe is left to page scrolling and does not change slide', () => {
    setup()
    swipe(300, 290, 160)
    expect(activeIndex()).toBe(0)
  })

  it('a swipe does not open the banner link, but a plain click does', () => {
    setup()
    swipe(300, 200)
    fireEvent.click(screen.getByAltText('Banner B'))
    expect(screen.queryByText('TRANG SẢN PHẨM')).toBeNull()

    fireEvent.click(screen.getByAltText('Banner B'))
    expect(screen.getByText('TRANG SẢN PHẨM')).toBeTruthy()
  })

  it('dots, arrow buttons and keyboard arrows navigate', () => {
    setup()
    fireEvent.click(screen.getByRole('button', { name: 'Chuyển tới banner 3' }))
    expect(activeIndex()).toBe(2)
    expect(screen.getByRole('button', { name: 'Chuyển tới banner 3' }).getAttribute('aria-current')).toBe('true')

    fireEvent.click(screen.getByRole('button', { name: 'Banner tiếp theo' }))
    expect(activeIndex()).toBe(0)
    fireEvent.click(screen.getByRole('button', { name: 'Banner trước' }))
    expect(activeIndex()).toBe(2)

    fireEvent.keyDown(region(), { key: 'ArrowRight' })
    expect(activeIndex()).toBe(0)
    fireEvent.keyDown(region(), { key: 'ArrowLeft' })
    expect(activeIndex()).toBe(2)
  })

  it('a manual change restarts the timer instead of jumping again right away', () => {
    setup()
    act(() => vi.advanceTimersByTime(4000))
    fireEvent.click(screen.getByRole('button', { name: 'Chuyển tới banner 3' }))
    act(() => vi.advanceTimersByTime(4000))
    expect(activeIndex()).toBe(2)
    act(() => vi.advanceTimersByTime(1000))
    expect(activeIndex()).toBe(0)
  })
})
