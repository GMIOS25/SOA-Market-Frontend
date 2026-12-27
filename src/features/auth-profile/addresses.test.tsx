// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/env', () => ({
  env: {
    apiBaseUrl: 'http://api.test',
    demoMode: false,
  },
}))

import '@/lib/i18n'
import { clearAuthSession, setAuthSession } from '@/lib/auth/session'
import type { SvcIdn } from '@/api/generated'
import { AddressesPage } from './pages/AddressesPage'

type AddressDTO = SvcIdn.components['schemas']['AddressDTO']

const BUYER_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const ADDR_1_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const ADDR_2_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function makeAddress(overrides: Partial<AddressDTO> = {}): AddressDTO {
  return {
    addressId: ADDR_1_ID,
    userId: BUYER_ID,
    receiver: 'Nguyễn Khánh Dương',
    phone: '0901234567',
    line: '01 Võ Văn Ngân',
    ward: 'Phường Linh Chiểu',
    district: 'TP. Thủ Đức',
    province: 'TP. Hồ Chí Minh',
    isDefault: true,
    createdAt: '2026-11-20T00:00:00Z',
    updatedAt: '2026-11-20T00:00:00Z',
    ...overrides,
  }
}

function renderAddressesPage() {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={['/account/addresses']}>
        <AddressesPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  setAuthSession({
    accessToken: 'jwt-buyer-test',
    refreshToken: 'rt-buyer-test',
    user: {
      userId: BUYER_ID,
      email: 'buyer@soa.vn',
      fullName: 'Nguyễn Khánh Dương',
      phone: '0901234567',
      status: 'ACTIVE',
      roles: ['BUYER'],
      createdAt: '2026-11-01T00:00:00Z',
    },
  })
})

afterEach(() => {
  vi.restoreAllMocks()
  clearAuthSession()
  cleanup()
})

describe('AddressesPage (/account/addresses — REQ-QOL-007 A1)', () => {
  it('creates an address via cascading searchable selectboxes and sends canonical names', async () => {
    let createdPayload: Record<string, unknown> | null = null
    const list: AddressDTO[] = []

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const req = input as Request
      const path = new URL(req.url, 'http://localhost').pathname
      if (path === '/v1/users/me/addresses' && req.method === 'GET') {
        return jsonResponse({ data: [...list] })
      }
      if (path === '/v1/users/me/addresses' && req.method === 'POST') {
        createdPayload = (await req.clone().json()) as Record<string, unknown>
        const created = makeAddress({
          addressId: ADDR_2_ID,
          receiver: String(createdPayload.receiver),
          phone: String(createdPayload.phone),
          line: String(createdPayload.line),
          province: String(createdPayload.province),
          district: String(createdPayload.district),
          ward: String(createdPayload.ward),
          isDefault: Boolean(createdPayload.isDefault),
        })
        list.push(created)
        return jsonResponse(created, 201)
      }
      return jsonResponse({ code: 'NOT_FOUND', message: 'Unhandled' }, 404)
    })

    const user = userEvent.setup()
    renderAddressesPage()

    await screen.findByText('Chưa có địa chỉ giao hàng nào')
    await user.click(screen.getAllByRole('button', { name: 'Thêm địa chỉ mới' })[0]!)

    const dialog = await screen.findByRole('dialog')
    const provinceBtn = within(dialog).getByRole('combobox', { name: 'Tỉnh/Thành phố' }) as HTMLButtonElement
    const districtBtn = within(dialog).getByRole('combobox', { name: 'Quận/Huyện' }) as HTMLButtonElement
    const wardBtn = within(dialog).getByRole('combobox', { name: 'Phường/Xã' }) as HTMLButtonElement

    await waitFor(() => expect(provinceBtn.disabled).toBe(false))
    expect(districtBtn.disabled).toBe(true)
    expect(wardBtn.disabled).toBe(true)

    await user.click(provinceBtn)
    await user.type(within(dialog).getByRole('textbox', { name: 'Tìm kiếm Tỉnh/Thành phố' }), 'da nang')
    await user.click(within(dialog).getByRole('option', { name: 'Thành phố Đà Nẵng' }))

    await user.click(districtBtn)
    await user.type(within(dialog).getByRole('textbox', { name: 'Tìm kiếm Quận/Huyện' }), 'hai chau')
    await user.click(within(dialog).getByRole('option', { name: 'Quận Hải Châu' }))

    await user.click(wardBtn)
    await user.type(within(dialog).getByRole('textbox', { name: 'Tìm kiếm Phường/Xã' }), 'thach thang')
    await user.click(within(dialog).getByRole('option', { name: 'Phường Thạch Thang' }))

    await user.type(within(dialog).getByLabelText('Số nhà, tên đường'), '52 Bạch Đằng')
    await user.click(within(dialog).getByRole('button', { name: 'Lưu địa chỉ' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(createdPayload).toMatchObject({
      province: 'Thành phố Đà Nẵng',
      district: 'Quận Hải Châu',
      ward: 'Phường Thạch Thang',
      line: '52 Bạch Đằng',
    })
  })

  it('hydrates legacy address values in edit mode and submits updated cascading selection', async () => {
    let updatedPayload: Record<string, unknown> | null = null
    const existing = makeAddress()

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const req = input as Request
      const path = new URL(req.url, 'http://localhost').pathname
      if (path === '/v1/users/me/addresses' && req.method === 'GET') {
        return jsonResponse({ data: [existing] })
      }
      if (path === `/v1/users/me/addresses/${ADDR_1_ID}` && req.method === 'PUT') {
        updatedPayload = (await req.clone().json()) as Record<string, unknown>
        return jsonResponse({ ...existing, ...updatedPayload })
      }
      return jsonResponse({ code: 'NOT_FOUND', message: 'Unhandled' }, 404)
    })

    const user = userEvent.setup()
    renderAddressesPage()

    await screen.findByText('Nguyễn Khánh Dương')
    await user.click(screen.getByRole('button', { name: 'Sửa' }))

    const dialog = await screen.findByRole('dialog')
    const provinceBtn = within(dialog).getByRole('combobox', { name: 'Tỉnh/Thành phố' }) as HTMLButtonElement
    const districtBtn = within(dialog).getByRole('combobox', { name: 'Quận/Huyện' }) as HTMLButtonElement
    const wardBtn = within(dialog).getByRole('combobox', { name: 'Phường/Xã' }) as HTMLButtonElement

    await waitFor(() => expect(provinceBtn.textContent).toContain('Thành phố Hồ Chí Minh'))
    expect(districtBtn.disabled).toBe(false)
    expect(districtBtn.textContent).toContain('Thành phố Thủ Đức')
    expect(wardBtn.disabled).toBe(false)
    expect(wardBtn.textContent).toContain('Phường Linh Chiểu')

    // Change District -> Ward resets, select new Ward
    await user.click(districtBtn)
    await user.type(within(dialog).getByRole('textbox', { name: 'Tìm kiếm Quận/Huyện' }), 'quan 1')
    await user.click(within(dialog).getByRole('option', { name: 'Quận 1' }))
    expect(wardBtn.textContent).toContain('Chọn Phường/Xã')

    await user.click(wardBtn)
    await user.click(within(dialog).getByRole('option', { name: 'Phường Bến Thành' }))

    await user.click(within(dialog).getByRole('button', { name: 'Lưu địa chỉ' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(updatedPayload).toMatchObject({
      province: 'Thành phố Hồ Chí Minh',
      district: 'Quận 1',
      ward: 'Phường Bến Thành',
    })
  })

  it('keeps modal open with field errors when incomplete and maps 422 details[].field', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const req = input as Request
      const path = new URL(req.url, 'http://localhost').pathname
      if (path === '/v1/users/me/addresses' && req.method === 'GET') {
        return jsonResponse({ data: [] })
      }
      if (path === '/v1/users/me/addresses' && req.method === 'POST') {
        return jsonResponse(
          {
            code: 'VALIDATION_ERROR',
            message: 'Thông tin địa chỉ giao hàng không hợp lệ.',
            details: [{ field: 'ward', reason: 'Phường/Xã không khớp hệ thống vận chuyển' }],
          },
          422,
        )
      }
      return jsonResponse({ code: 'NOT_FOUND', message: 'Unhandled' }, 404)
    })

    const user = userEvent.setup()
    renderAddressesPage()

    await screen.findByText('Chưa có địa chỉ giao hàng nào')
    await user.click(screen.getAllByRole('button', { name: 'Thêm địa chỉ mới' })[0]!)

    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Lưu địa chỉ' }))

    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(within(dialog).getByText('Vui lòng chọn Tỉnh/Thành phố')).toBeTruthy()
    expect(within(dialog).getByText('Vui lòng chọn Quận/Huyện')).toBeTruthy()
    expect(within(dialog).getByText('Vui lòng chọn Phường/Xã')).toBeTruthy()
    expect(within(dialog).getByRole('combobox', { name: 'Tỉnh/Thành phố' }).getAttribute('aria-invalid')).toBe('true')

    // Fill all fields -> trigger backend 422 mapping on ward
    await waitFor(() =>
      expect((within(dialog).getByRole('combobox', { name: 'Tỉnh/Thành phố' }) as HTMLButtonElement).disabled).toBe(false),
    )
    await user.click(within(dialog).getByRole('combobox', { name: 'Tỉnh/Thành phố' }))
    await user.click(within(dialog).getByRole('option', { name: 'Thành phố Hồ Chí Minh' }))
    await user.click(within(dialog).getByRole('combobox', { name: 'Quận/Huyện' }))
    await user.click(within(dialog).getByRole('option', { name: 'Quận 1' }))
    await user.click(within(dialog).getByRole('combobox', { name: 'Phường/Xã' }))
    await user.click(within(dialog).getByRole('option', { name: 'Phường Bến Nghé' }))
    await user.type(within(dialog).getByLabelText('Số nhà, tên đường'), '123 Lê Lợi')
    await user.click(within(dialog).getByRole('button', { name: 'Lưu địa chỉ' }))

    expect(await within(dialog).findByText('Phường/Xã không khớp hệ thống vận chuyển')).toBeTruthy()
    expect(within(dialog).getByRole('combobox', { name: 'Phường/Xã' }).getAttribute('aria-invalid')).toBe('true')
  })
})
