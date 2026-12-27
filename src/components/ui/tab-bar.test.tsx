// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TabBar } from './tab-bar'

const TABS = [
  { value: 'OPEN', label: 'Đang mở' },
  { value: 'RESOLVED', label: 'Đã xử lý' },
]

afterEach(cleanup)

describe('TabBar', () => {
  it('marks only the selected tab and keeps every label on one line inside the bar', () => {
    render(<TabBar label="Lọc theo trạng thái" tabs={TABS} value="RESOLVED" onChange={() => {}} />)
    const tablist = screen.getByRole('tablist', { name: 'Lọc theo trạng thái' })
    const tabs = within(tablist).getAllByRole('tab')

    expect(tabs.map((tab) => tab.textContent)).toEqual(['Đang mở', 'Đã xử lý'])
    expect(tabs.map((tab) => tab.getAttribute('aria-selected'))).toEqual(['false', 'true'])
    for (const tab of tabs) expect(tab.classList.contains('whitespace-nowrap')).toBe(true)
    // Cuộn ngang khi chật, nhưng không có thanh cuộn dọc.
    expect(tablist.classList.contains('overflow-x-auto')).toBe(true)
    expect(tablist.classList.contains('overflow-y-hidden')).toBe(true)
  })

  it('reports the clicked tab', () => {
    const onChange = vi.fn()
    render(<TabBar label="Lọc theo trạng thái" tabs={TABS} value="OPEN" onChange={onChange} />)

    fireEvent.click(screen.getByRole('tab', { name: 'Đã xử lý' }))

    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledWith('RESOLVED')
  })
})
