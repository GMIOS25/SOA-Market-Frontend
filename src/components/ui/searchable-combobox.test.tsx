// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './dialog'
import { SearchableCombobox, type ComboboxOption } from './searchable-combobox'

const SAMPLE_OPTIONS: ComboboxOption[] = [
  { value: 'Thành phố Hồ Chí Minh', label: 'Thành phố Hồ Chí Minh', searchText: 'thanh pho ho chi minh hcm tphcm' },
  { value: 'Thành phố Hà Nội', label: 'Thành phố Hà Nội', searchText: 'thanh pho ha noi hn' },
  { value: 'Thành phố Đà Nẵng', label: 'Thành phố Đà Nẵng', searchText: 'thanh pho da nang dn' },
  { value: 'Thành phố Huế', label: 'Thành phố Huế', searchText: 'thanh pho hue thua thien hue' },
]

function Harness({
  initialValue = '',
  disabled = false,
  invalid = false,
  describedBy,
  onSelect,
}: {
  initialValue?: string
  disabled?: boolean
  invalid?: boolean
  describedBy?: string
  onSelect?: (val: string) => void
}) {
  const [value, setValue] = useState(initialValue)
  return (
    <div>
      <label htmlFor="city">Tỉnh/Thành phố</label>
      <SearchableCombobox
        id="city"
        value={value}
        options={SAMPLE_OPTIONS}
        onValueChange={(next) => {
          setValue(next)
          onSelect?.(next)
        }}
        placeholder="Chọn Tỉnh/Thành phố"
        searchPlaceholder="Gõ để tìm..."
        searchAriaLabel="Tìm kiếm Tỉnh/Thành phố"
        clearSearchLabel="Xóa tìm kiếm"
        emptyMessage="Không có kết quả"
        disabled={disabled}
        invalid={invalid}
        describedBy={describedBy}
      />
    </div>
  )
}

afterEach(() => {
  cleanup()
})

describe('SearchableCombobox', () => {
  it('opens on click, filters Vietnamese diacritics, clears search, and shows empty state', async () => {
    const user = userEvent.setup()
    render(<Harness />)

    const trigger = screen.getByRole('combobox', { name: 'Tỉnh/Thành phố' })
    expect(trigger.textContent).toContain('Chọn Tỉnh/Thành phố')
    expect(trigger.getAttribute('aria-expanded')).toBe('false')

    await user.click(trigger)
    expect(trigger.getAttribute('aria-expanded')).toBe('true')

    const searchInput = screen.getByRole('textbox', { name: 'Tìm kiếm Tỉnh/Thành phố' })
    await user.type(searchInput, 'ho chi minh')

    const options = screen.getAllByRole('option')
    expect(options).toHaveLength(1)
    expect(options[0]?.textContent).toContain('Thành phố Hồ Chí Minh')

    await user.click(screen.getByRole('button', { name: 'Xóa tìm kiếm' }))
    expect(screen.getAllByRole('option')).toHaveLength(4)

    await user.type(searchInput, 'khong ton tai')
    expect(screen.getByText('Không có kết quả')).toBeTruthy()
    expect(screen.queryAllByRole('option')).toHaveLength(0)

    await user.click(screen.getByRole('button', { name: 'Xóa tìm kiếm' }))
    await user.type(searchInput, 'đà nẵng')
    await user.click(screen.getByRole('option', { name: 'Thành phố Đà Nẵng' }))
    expect(trigger.textContent).toContain('Thành phố Đà Nẵng')
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
  })

  it('supports keyboard navigation, Enter selection without submitting enclosing form, Tab close, and Escape restore focus', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault())
    const onSelect = vi.fn()

    render(
      <form onSubmit={onSubmit}>
        <Harness onSelect={onSelect} />
        <button type="submit">Lưu</button>
      </form>,
    )

    const trigger = screen.getByRole('combobox', { name: 'Tỉnh/Thành phố' })
    trigger.focus()

    await user.keyboard('{ArrowDown}')
    expect(trigger.getAttribute('aria-expanded')).toBe('true')

    // Wrap around Up -> last item (Huế)
    await user.keyboard('{ArrowUp}')
    expect(screen.getByRole('option', { name: 'Thành phố Huế' }).getAttribute('data-active')).toBe('true')

    // Wrap around Down -> first item (HCM)
    await user.keyboard('{ArrowDown}')
    expect(screen.getByRole('option', { name: 'Thành phố Hồ Chí Minh' }).getAttribute('data-active')).toBe('true')

    await user.keyboard('{ArrowDown}{Enter}')
    expect(onSelect).toHaveBeenCalledWith('Thành phố Hà Nội')
    expect(onSubmit).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(trigger)
    expect(trigger.getAttribute('aria-expanded')).toBe('false')

    // Open with Enter, close with Escape and keep focus on trigger
    await user.keyboard('{Enter}')
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    await user.keyboard('{Escape}')
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(trigger)

    // Open with Space, Tab moves focus to next control and closes panel
    await user.keyboard(' ')
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    await user.tab()
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Lưu' }))
  })

  it('closes only the combobox on Escape when rendered inside a Radix Dialog', async () => {
    const user = userEvent.setup()
    const onOpenChange = vi.fn()

    render(
      <Dialog open onOpenChange={onOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Thêm địa chỉ</DialogTitle>
            <DialogDescription>Mô tả</DialogDescription>
          </DialogHeader>
          <Harness />
        </DialogContent>
      </Dialog>,
    )

    const dialog = await screen.findByRole('dialog')
    const trigger = within(dialog).getByRole('combobox', { name: 'Tỉnh/Thành phố' })
    await user.click(trigger)
    expect(trigger.getAttribute('aria-expanded')).toBe('true')

    await user.keyboard('{Escape}')
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(onOpenChange).not.toHaveBeenCalledWith(false)
    expect(document.activeElement).toBe(trigger)
  })

  it('exposes disabled, aria-invalid, and aria-describedby attributes', async () => {
    const user = userEvent.setup()
    const { rerender } = render(<Harness disabled />)

    const disabledTrigger = screen.getByRole('combobox', { name: 'Tỉnh/Thành phố' }) as HTMLButtonElement
    expect(disabledTrigger.disabled).toBe(true)
    await user.click(disabledTrigger)
    expect(disabledTrigger.getAttribute('aria-expanded')).toBe('false')

    rerender(<Harness invalid describedBy="city-err" />)
    const invalidTrigger = screen.getByRole('combobox', { name: 'Tỉnh/Thành phố' })
    expect(invalidTrigger.getAttribute('aria-invalid')).toBe('true')
    expect(invalidTrigger.getAttribute('aria-describedby')).toBe('city-err')
  })
})
