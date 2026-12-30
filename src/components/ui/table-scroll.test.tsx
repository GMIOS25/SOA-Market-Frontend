// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { TableScroll } from './table-scroll'

afterEach(cleanup)

type Box = { clientWidth: number; scrollWidth: number }

function mount(ui: ReactElement) {
  const view = render(ui)
  const wrapper = view.container.firstElementChild as HTMLElement
  return { ...view, wrapper }
}

/** jsdom không bố trí nên gán thẳng kích thước của vùng cuộn rồi render lại để thành phần đo lại. */
function layout(wrapper: HTMLElement, box: Box) {
  Object.defineProperties(wrapper, {
    clientWidth: { value: box.clientWidth, configurable: true },
    scrollWidth: { value: box.scrollWidth, configurable: true },
    scrollLeft: { value: 0, writable: true, configurable: true },
  })
}

const FITS: Box = { clientWidth: 600, scrollWidth: 600 }
const OVERFLOWS: Box = { clientWidth: 300, scrollWidth: 600 }

describe('TableScroll', () => {
  const table = (
    <table>
      <tbody>
        <tr>
          <td>Ô</td>
        </tr>
      </tbody>
    </table>
  )

  it('stays a plain container while the table fits', () => {
    const { wrapper, rerender } = mount(<TableScroll label="Đơn hàng">{table}</TableScroll>)
    layout(wrapper, FITS)
    rerender(<TableScroll label="Đơn hàng">{table}</TableScroll>)

    expect(wrapper.getAttribute('role')).toBeNull()
    expect(wrapper.getAttribute('tabindex')).toBeNull()
    expect(wrapper.getAttribute('aria-label')).toBeNull()
  })

  it('becomes a named, keyboard-focusable region once the table is wider than its box', () => {
    const { wrapper, rerender } = mount(<TableScroll label="Đơn hàng">{table}</TableScroll>)
    layout(wrapper, OVERFLOWS)
    rerender(<TableScroll label="Đơn hàng">{table}</TableScroll>)

    expect(wrapper.getAttribute('role')).toBe('region')
    expect(wrapper.getAttribute('aria-label')).toBe('Đơn hàng')
    expect(wrapper.getAttribute('tabindex')).toBe('0')
    expect(wrapper.hasAttribute('data-scroll-end')).toBe(true)
    expect(wrapper.hasAttribute('data-scroll-start')).toBe(false)
  })

  it('moves the edge fade to the left once the table is scrolled to its end', () => {
    const { wrapper, rerender } = mount(<TableScroll label="Đơn hàng">{table}</TableScroll>)
    layout(wrapper, OVERFLOWS)
    rerender(<TableScroll label="Đơn hàng">{table}</TableScroll>)

    wrapper.scrollLeft = OVERFLOWS.scrollWidth - OVERFLOWS.clientWidth
    fireEvent.scroll(wrapper)

    expect(wrapper.hasAttribute('data-scroll-end')).toBe(false)
    expect(wrapper.hasAttribute('data-scroll-start')).toBe(true)
    // Vẫn cuộn ngược về đầu được nên vùng vẫn nhận focus.
    expect(wrapper.getAttribute('tabindex')).toBe('0')
  })

  it('never fades the right edge when the last column is pinned', () => {
    const { wrapper, rerender } = mount(<TableScroll stickyEnd label="Đơn hàng">{table}</TableScroll>)
    layout(wrapper, OVERFLOWS)
    rerender(<TableScroll stickyEnd label="Đơn hàng">{table}</TableScroll>)

    expect(wrapper.getAttribute('tabindex')).toBe('0')
    expect(wrapper.hasAttribute('data-scroll-end')).toBe(false)
  })
})
