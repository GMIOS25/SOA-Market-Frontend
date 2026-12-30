// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import '@/lib/i18n'
import {
  toLocationProvince,
  toLocationWard,
  type ProvincesLoader,
  type WardsLoader,
} from '@/lib/vietnam-addresses'
import {
  VietnamAddressSelect,
  type VietnamAddressErrors,
  type VietnamAddressValue,
} from './vietnam-address-select'

const PROVINCES = [
  toLocationProvince({ code: '30', name: 'Hồ Chí Minh', fullName: 'Thành phố Hồ Chí Minh', slug: 'ho-chi-minh', type: 'city', isCentral: true }),
  toLocationProvince({ code: '01', name: 'Hà Nội', fullName: 'Thành phố Hà Nội', slug: 'ha-noi', type: 'city', isCentral: true }),
]

const WARDS_BY_CODE: Record<string, ReturnType<typeof toLocationWard>[]> = {
  '30': [
    toLocationWard({ code: '00002', provinceCode: '30', name: 'Dĩ An', fullName: 'Phường Dĩ An', displayFullName: 'Phường Dĩ An, Thành phố Hồ Chí Minh', slug: 'di-an', type: 'ward' }),
    toLocationWard({ code: '00077', provinceCode: '30', name: 'Thủ Đức', fullName: 'Phường Thủ Đức', displayFullName: 'Phường Thủ Đức, Thành phố Hồ Chí Minh', slug: 'thu-duc', type: 'ward' }),
  ],
  '01': [
    toLocationWard({ code: '00013', provinceCode: '01', name: 'Hà Đông', fullName: 'Phường Hà Đông', displayFullName: 'Phường Hà Đông, Thành phố Hà Nội', slug: 'ha-dong', type: 'ward' }),
  ],
}

const defaultProvincesLoader: ProvincesLoader = async () => PROVINCES
const defaultWardsLoader: WardsLoader = async (code) => WARDS_BY_CODE[code] ?? []

function Harness({
  initial = { province: '', district: '', ward: '' },
  errors,
  provincesLoader = defaultProvincesLoader,
  wardsLoader = defaultWardsLoader,
  onValueChange,
}: {
  initial?: VietnamAddressValue
  errors?: VietnamAddressErrors
  provincesLoader?: ProvincesLoader
  wardsLoader?: WardsLoader
  onValueChange?: (next: { province: string; district: string; ward: string }) => void
}) {
  const [val, setVal] = useState<VietnamAddressValue>(initial)
  const qc = useState(() => new QueryClient({ defaultOptions: { queries: { retry: false } } }))[0]
  return (
    <QueryClientProvider client={qc}>
      <VietnamAddressSelect
        idPrefix="test-addr"
        value={val}
        onChange={(next) => {
          setVal(next)
          onValueChange?.(next)
        }}
        errors={errors}
        provincesLoader={provincesLoader}
        wardsLoader={wardsLoader}
      />
    </QueryClientProvider>
  )
}

afterEach(() => {
  cleanup()
})

describe('VietnamAddressSelect (2-tier API-backed)', () => {
  it('enforces cascading disabled state, diacritic-insensitive search, and resets ward on province change', async () => {
    const user = userEvent.setup()
    const onValueChange = vi.fn()
    render(<Harness onValueChange={onValueChange} />)

    const provinceBtn = await screen.findByRole('combobox', { name: 'Tỉnh/Thành phố' })
    await waitFor(() => expect((provinceBtn as HTMLButtonElement).disabled).toBe(false))

    const wardBtn = screen.getByRole('combobox', { name: 'Phường/Xã' }) as HTMLButtonElement
    expect(wardBtn.disabled).toBe(true)
    expect(wardBtn.textContent).toContain('Chọn Tỉnh/Thành phố trước')
    expect(screen.queryByRole('combobox', { name: 'Quận/Huyện' })).toBeNull()

    await user.click(provinceBtn)
    await user.type(screen.getByRole('textbox', { name: 'Tìm kiếm Tỉnh/Thành phố' }), 'ho chi minh')
    await user.click(screen.getByRole('option', { name: 'Thành phố Hồ Chí Minh' }))

    await waitFor(() => expect(wardBtn.disabled).toBe(false))
    await user.click(wardBtn)
    await user.type(screen.getByRole('textbox', { name: 'Tìm kiếm Phường/Xã' }), 'di an')
    await user.click(screen.getByRole('option', { name: 'Phường Dĩ An' }))

    expect(wardBtn.textContent).toContain('Phường Dĩ An')
    expect(onValueChange).toHaveBeenLastCalledWith({
      province: 'Thành phố Hồ Chí Minh',
      district: '',
      ward: 'Phường Dĩ An',
    })

    // Changing Province resets Ward and loads the new province's wards
    await user.click(provinceBtn)
    await user.type(screen.getByRole('textbox', { name: 'Tìm kiếm Tỉnh/Thành phố' }), 'ha noi')
    await user.click(screen.getByRole('option', { name: 'Thành phố Hà Nội' }))

    expect(onValueChange).toHaveBeenLastCalledWith({
      province: 'Thành phố Hà Nội',
      district: '',
      ward: '',
    })
    await waitFor(() => expect(wardBtn.disabled).toBe(false))
    expect(wardBtn.textContent).toContain('Chọn Phường/Xã')

    await user.click(wardBtn)
    expect(screen.getByRole('option', { name: 'Phường Hà Đông' })).toBeTruthy()
  })

  it('hydrates legacy abbreviated province in edit mode (A1)', async () => {
    render(
      <Harness
        initial={{
          province: 'TP. Hồ Chí Minh',
          district: 'TP. Thủ Đức',
          ward: 'Phường Dĩ An',
        }}
      />,
    )

    const provinceBtn = await screen.findByRole('combobox', { name: 'Tỉnh/Thành phố' })
    await waitFor(() => expect(provinceBtn.textContent).toContain('Thành phố Hồ Chí Minh'))

    const wardBtn = screen.getByRole('combobox', { name: 'Phường/Xã' }) as HTMLButtonElement
    await waitFor(() => expect(wardBtn.disabled).toBe(false))
    expect(wardBtn.textContent).toContain('Phường Dĩ An')
  })

  it('displays field validation errors with aria-invalid (E1)', async () => {
    render(
      <Harness
        errors={{
          province: 'Vui lòng chọn Tỉnh/Thành phố',
          ward: 'Vui lòng chọn Phường/Xã',
        }}
      />,
    )

    const provinceBtn = await screen.findByRole('combobox', { name: 'Tỉnh/Thành phố' })
    const wardBtn = screen.getByRole('combobox', { name: 'Phường/Xã' })

    expect(provinceBtn.getAttribute('aria-invalid')).toBe('true')
    expect(wardBtn.getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByText('Vui lòng chọn Tỉnh/Thành phố')).toBeTruthy()
    expect(screen.getByText('Vui lòng chọn Phường/Xã')).toBeTruthy()
  })

  it('shows error banner with retry button when provinces or wards API fails and recovers on retry (E2)', async () => {
    const user = userEvent.setup()
    let provAttempt = 0
    const flakyProvinces: ProvincesLoader = async () => {
      provAttempt += 1
      if (provAttempt === 1) throw new Error('Provinces 503')
      return PROVINCES
    }
    let wardAttempt = 0
    const flakyWards: WardsLoader = async (code) => {
      wardAttempt += 1
      if (wardAttempt === 1) throw new Error('Wards 503')
      return WARDS_BY_CODE[code] ?? []
    }

    render(<Harness provincesLoader={flakyProvinces} wardsLoader={flakyWards} />)

    const provAlert = await screen.findByRole('alert')
    expect(provAlert.textContent).toContain('Không thể tải danh sách Tỉnh/Thành phố')
    await user.click(screen.getByRole('button', { name: 'Thử tải lại danh sách' }))

    const provinceBtn = screen.getByRole('combobox', { name: 'Tỉnh/Thành phố' }) as HTMLButtonElement
    await waitFor(() => {
      expect(screen.queryByRole('alert')).toBeNull()
      expect(provinceBtn.disabled).toBe(false)
    })

    await user.click(provinceBtn)
    await user.click(screen.getByRole('option', { name: 'Thành phố Hồ Chí Minh' }))

    const wardAlert = await screen.findByRole('alert')
    expect(wardAlert.textContent).toContain('Không thể tải danh sách Phường/Xã')
    await user.click(screen.getByRole('button', { name: 'Thử tải lại danh sách' }))

    const wardBtn = screen.getByRole('combobox', { name: 'Phường/Xã' }) as HTMLButtonElement
    await waitFor(() => {
      expect(screen.queryByRole('alert')).toBeNull()
      expect(wardBtn.disabled).toBe(false)
    })
    expect(provAttempt).toBe(2)
    expect(wardAttempt).toBe(2)
  })
})
