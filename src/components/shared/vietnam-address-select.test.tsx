// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import '@/lib/i18n'
import { loadVietnamAddresses, type VietnamAddressLoader } from '@/lib/vietnam-addresses'
import {
  VietnamAddressSelect,
  type VietnamAddressErrors,
  type VietnamAddressValue,
} from './vietnam-address-select'

function Harness({
  initial = { province: '', district: '', ward: '' },
  errors,
  loader,
  onValueChange,
}: {
  initial?: VietnamAddressValue
  errors?: VietnamAddressErrors
  loader?: VietnamAddressLoader
  onValueChange?: (next: VietnamAddressValue) => void
}) {
  const [val, setVal] = useState<VietnamAddressValue>(initial)
  return (
    <VietnamAddressSelect
      idPrefix="test-addr"
      value={val}
      onChange={(next) => {
        setVal(next)
        onValueChange?.(next)
      }}
      errors={errors}
      loader={loader}
    />
  )
}

afterEach(() => {
  cleanup()
})

describe('VietnamAddressSelect (REQ-QOL-007)', () => {
  it('enforces cascading disabled state, diacritic-insensitive search, and resets children on parent change', async () => {
    const user = userEvent.setup()
    const onValueChange = vi.fn()
    render(<Harness onValueChange={onValueChange} />)

    const provinceBtn = await screen.findByRole('combobox', { name: 'Tỉnh/Thành phố' })
    await waitFor(() => expect((provinceBtn as HTMLButtonElement).disabled).toBe(false))

    const districtBtn = screen.getByRole('combobox', { name: 'Quận/Huyện' }) as HTMLButtonElement
    const wardBtn = screen.getByRole('combobox', { name: 'Phường/Xã' }) as HTMLButtonElement

    expect(districtBtn.disabled).toBe(true)
    expect(districtBtn.textContent).toContain('Chọn Tỉnh/Thành phố trước')
    expect(wardBtn.disabled).toBe(true)
    expect(wardBtn.textContent).toContain('Chọn Quận/Huyện trước')

    // AC3: search without diacritics
    await user.click(provinceBtn)
    await user.type(screen.getByRole('textbox', { name: 'Tìm kiếm Tỉnh/Thành phố' }), 'ho chi minh')
    await user.click(screen.getByRole('option', { name: 'Thành phố Hồ Chí Minh' }))

    expect(districtBtn.disabled).toBe(false)
    expect(wardBtn.disabled).toBe(true)

    // Pick District -> unlocks Ward
    await user.click(districtBtn)
    await user.type(screen.getByRole('textbox', { name: 'Tìm kiếm Quận/Huyện' }), 'thu duc')
    await user.click(screen.getByRole('option', { name: 'Thành phố Thủ Đức' }))

    expect(wardBtn.disabled).toBe(false)

    // Pick Ward
    await user.click(wardBtn)
    await user.type(screen.getByRole('textbox', { name: 'Tìm kiếm Phường/Xã' }), 'linh chieu')
    await user.click(screen.getByRole('option', { name: 'Phường Linh Chiểu' }))

    expect(wardBtn.textContent).toContain('Phường Linh Chiểu')

    // Change District -> clears Ward
    await user.click(districtBtn)
    await user.type(screen.getByRole('textbox', { name: 'Tìm kiếm Quận/Huyện' }), 'quan 1')
    await user.click(screen.getByRole('option', { name: 'Quận 1' }))
    expect(districtBtn.textContent).toContain('Quận 1')
    expect(wardBtn.disabled).toBe(false)
    expect(wardBtn.textContent).toContain('Chọn Phường/Xã')

    // Pick Ward under Quận 1 then change Province -> clears both District & Ward and re-locks Ward
    await user.click(wardBtn)
    await user.click(screen.getByRole('option', { name: 'Phường Bến Nghé' }))
    expect(wardBtn.textContent).toContain('Phường Bến Nghé')

    await user.click(provinceBtn)
    await user.type(screen.getByRole('textbox', { name: 'Tìm kiếm Tỉnh/Thành phố' }), 'ha noi')
    await user.click(screen.getByRole('option', { name: 'Thành phố Hà Nội' }))

    expect(districtBtn.disabled).toBe(false)
    expect(districtBtn.textContent).toContain('Chọn Quận/Huyện')
    expect(wardBtn.disabled).toBe(true)
    expect(wardBtn.textContent).toContain('Chọn Quận/Huyện trước')
    expect(onValueChange).toHaveBeenLastCalledWith({
      province: 'Thành phố Hà Nội',
      district: '',
      ward: '',
    })
  })

  it('hydrates all 3 levels when initialized with legacy abbreviated values (A1)', async () => {
    render(
      <Harness
        initial={{
          province: 'TP. Hồ Chí Minh',
          district: 'TP. Thủ Đức',
          ward: 'Phường Linh Chiểu',
        }}
      />,
    )

    const provinceBtn = await screen.findByRole('combobox', { name: 'Tỉnh/Thành phố' })
    await waitFor(() => expect(provinceBtn.textContent).toContain('Thành phố Hồ Chí Minh'))

    const districtBtn = screen.getByRole('combobox', { name: 'Quận/Huyện' }) as HTMLButtonElement
    const wardBtn = screen.getByRole('combobox', { name: 'Phường/Xã' }) as HTMLButtonElement
    expect(districtBtn.disabled).toBe(false)
    expect(districtBtn.textContent).toContain('Thành phố Thủ Đức')
    expect(wardBtn.disabled).toBe(false)
    expect(wardBtn.textContent).toContain('Phường Linh Chiểu')
  })

  it('displays field validation errors with aria-invalid (E1)', async () => {
    render(
      <Harness
        errors={{
          province: 'Vui lòng chọn Tỉnh/Thành phố',
          district: 'Vui lòng chọn Quận/Huyện',
          ward: 'Vui lòng chọn Phường/Xã',
        }}
      />,
    )

    const provinceBtn = await screen.findByRole('combobox', { name: 'Tỉnh/Thành phố' })
    const districtBtn = screen.getByRole('combobox', { name: 'Quận/Huyện' })
    const wardBtn = screen.getByRole('combobox', { name: 'Phường/Xã' })

    expect(provinceBtn.getAttribute('aria-invalid')).toBe('true')
    expect(districtBtn.getAttribute('aria-invalid')).toBe('true')
    expect(wardBtn.getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByText('Vui lòng chọn Tỉnh/Thành phố')).toBeTruthy()
    expect(screen.getByText('Vui lòng chọn Quận/Huyện')).toBeTruthy()
    expect(screen.getByText('Vui lòng chọn Phường/Xã')).toBeTruthy()
  })

  it('shows error banner with retry button when data loading fails and recovers on retry (E2)', async () => {
    const user = userEvent.setup()
    let attempt = 0
    const flakyLoader: VietnamAddressLoader = async () => {
      attempt += 1
      if (attempt === 1) {
        throw new Error('Chunk load failed')
      }
      return loadVietnamAddresses()
    }

    render(<Harness loader={flakyLoader} />)

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('Không thể tải danh sách địa giới hành chính')
    const retryBtn = screen.getByRole('button', { name: 'Thử tải lại danh sách' })
    expect((screen.getByRole('combobox', { name: 'Tỉnh/Thành phố' }) as HTMLButtonElement).disabled).toBe(true)

    await user.click(retryBtn)

    await waitFor(() => {
      expect(screen.queryByRole('alert')).toBeNull()
      expect((screen.getByRole('combobox', { name: 'Tỉnh/Thành phố' }) as HTMLButtonElement).disabled).toBe(false)
    })
    expect(attempt).toBe(2)
  })
})
