// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/env', () => ({
  env: {
    apiBaseUrl: 'http://api.test',
    demoMode: false,
    mediaBaseUrl: 'http://media.test/public-products',
    features: { v2Security: true },
  },
  features: { v2Security: true },
  isFeatureEnabled: () => true,
}))

import { clearAuthSession, getAuthSession, setAuthSession } from '@/lib/auth/session'
import i18n from '@/lib/i18n'
import { LoginPage } from './pages/LoginPage'
import { ProfilePage } from './pages/ProfilePage'

const fetchMock = vi.fn<typeof fetch>()
const reqUrl = (input: RequestInfo | URL) =>
  typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url

function jsonRes(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function renderWithProviders(ui: React.ReactElement, initialEntries = ['/']) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <I18nextProvider i18n={i18n}>
        <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
      </I18nextProvider>
    </QueryClientProvider>,
  )
}

function seedSession(mfaEnabled = false) {
  setAuthSession({
    accessToken: 'jwt-u1',
    refreshToken: 'rt-u1',
    user: {
      userId: 'u-1',
      email: 'old@soa.vn',
      fullName: 'Người Dùng',
      phone: '0901234567',
      status: 'ACTIVE',
      roles: ['BUYER'],
      mfaEnabled,
      createdAt: '2026-01-01T00:00:00Z',
    },
  })
}

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  fetchMock.mockReset()
  clearAuthSession()
})

afterEach(() => {
  cleanup()
  clearAuthSession()
  vi.unstubAllGlobals()
})

describe('Phase 1 — Email Change, Password Step-up, Account Deletion & Recovery', () => {
  it('shows MFA field on password change when mfaEnabled=true and clears session after dual-step email change', async () => {
    seedSession(true)
    fetchMock.mockImplementation(async (input) => {
      const url = reqUrl(input)
      if (url.endsWith('/v1/users/me')) {
        return jsonRes({
          userId: 'u-1',
          email: 'old@soa.vn',
          fullName: 'Người Dùng',
          phone: '0901234567',
          status: 'ACTIVE',
          roles: ['BUYER'],
          mfaEnabled: true,
          mfaMethod: 'TOTP',
          createdAt: '2026-01-01T00:00:00Z',
        })
      }
      if (url.endsWith('/v1/users/me/email/initiate')) {
        return jsonRes({
          challengeId: '11111111-1111-1111-1111-111111111111',
          maskedEmail: 'ne***@soa.vn',
          expiresAt: '2026-12-30T14:00:00Z',
          oldEmailVerificationRequired: false,
        })
      }
      if (url.endsWith('/v1/users/me/email/verify')) {
        return jsonRes({
          userId: 'u-1',
          email: 'new@soa.vn',
          fullName: 'Người Dùng',
          phone: '0901234567',
          status: 'ACTIVE',
          roles: ['BUYER'],
          mfaEnabled: true,
          createdAt: '2026-01-01T00:00:00Z',
        })
      }
      return jsonRes({}, 404)
    })

    renderWithProviders(
      <Routes>
        <Route path="/account/profile" element={<ProfilePage />} />
        <Route path="/login" element={<div>Login Redirected</div>} />
      </Routes>,
      ['/account/profile'],
    )

    await screen.findByLabelText('Mã xác thực 2FA hoặc mã dự phòng')
    fireEvent.click(await screen.findByRole('button', { name: 'Đổi email' }))

    fireEvent.change(await screen.findByLabelText('Email mới'), { target: { value: 'new@soa.vn' } })
    fireEvent.change(screen.getByLabelText('Mật khẩu hiện tại', { selector: '#chg-email-pw' }), {
      target: { value: 'SecretPass123' },
    })
    fireEvent.change(screen.getByLabelText('Mã xác thực 2FA'), { target: { value: '123456' } })
    fireEvent.click(screen.getByRole('button', { name: 'Gửi mã xác nhận' }))

    await screen.findByLabelText('Mã OTP gửi tới email mới')
    fireEvent.change(screen.getByLabelText('Mã OTP gửi tới email mới'), { target: { value: '654321' } })
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận đổi email' }))

    await screen.findByText('Login Redirected')
    expect(getAuthSession().accessToken).toBeNull()
  })

  it('displays deletion blockers, fail-closed 503 retry state, and accepts exact XOA TAI KHOAN phrase', async () => {
    seedSession(false)
    let mode: '503' | 'blocked' | 'eligible' = '503'
    fetchMock.mockImplementation(async (input) => {
      const url = reqUrl(input)
      const method = typeof input === 'string' || input instanceof URL ? 'GET' : input.method
      if (url.endsWith('/v1/users/me') && method === 'GET') {
        return jsonRes({
          userId: 'u-1',
          email: 'old@soa.vn',
          fullName: 'Người Dùng',
          phone: '0901234567',
          status: 'ACTIVE',
          roles: ['BUYER'],
          mfaEnabled: false,
          createdAt: '2026-01-01T00:00:00Z',
        })
      }
      if (url.endsWith('/v1/users/me/deletion-eligibility')) {
        if (mode === '503') {
          return jsonRes({ code: 'ELIGIBILITY_CHECK_UNAVAILABLE', message: 'Dịch vụ kiểm tra tạm gián đoạn.' }, 503)
        }
        if (mode === 'blocked') {
          return jsonRes({
            eligible: false,
            blockers: [
              { code: 'OPEN_BUYER_ORDERS', message: 'Còn 2 đơn hàng chưa hoàn tất.', count: 2, actionUrl: '/account/orders' },
              { code: 'PENDING_SELLER_APPLICATION', message: 'Bạn đang có hồ sơ đăng ký người bán chờ duyệt.', count: 1, actionUrl: '/seller-onboarding' },
              { code: 'UNSETTLED_PAYABLES', message: 'Còn 1 khoản đối soát chưa tất toán.', count: 1, actionUrl: '/seller' },
            ],
            graceDays: 14,
            checkedAt: '2026-12-30T13:00:00Z',
            hasShop: false,
            openOrders: 2,
          })
        }
        return jsonRes({
          eligible: true,
          blockers: [],
          graceDays: 14,
          checkedAt: '2026-12-30T13:00:00Z',
          hasShop: false,
          openOrders: 0,
        })
      }
      if (url.endsWith('/v1/users/me') && method === 'DELETE') {
        return jsonRes({ status: 'PENDING_DELETION', remainingGracePeriod: '14 ngày' })
      }
      return jsonRes({}, 404)
    })

    renderWithProviders(
      <Routes>
        <Route path="/account/profile" element={<ProfilePage />} />
        <Route path="/login" element={<div>Login Deletion</div>} />
      </Routes>,
      ['/account/profile'],
    )

    fireEvent.click(await screen.findByRole('button', { name: 'Yêu cầu xóa tài khoản' }))
    await screen.findByText('Dịch vụ kiểm tra tạm gián đoạn.')

    mode = 'blocked'
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
    await screen.findByText(/Còn 2 đơn hàng chưa hoàn tất/i)
    const links = screen.getAllByRole('link', { name: 'Xử lý ngay' }).map((l) => l.getAttribute('href'))
    expect(links).toEqual(['/account/orders', '/seller-onboarding', '/seller'])

    fireEvent.click(screen.getAllByRole('button', { name: 'Đóng' })[0]!)
    mode = 'eligible'
    fireEvent.click(screen.getByRole('button', { name: 'Yêu cầu xóa tài khoản' }))

    await screen.findByPlaceholderText('XOA TAI KHOAN')
    expect(screen.getByText(/Dữ liệu sẽ bị xóa \(NĐ 13\/2023\/NĐ-CP\)/i)).toBeTruthy()
    expect(screen.getByText(/Dữ liệu giữ ẩn danh theo pháp luật/i)).toBeTruthy()

    const submitBtn = screen.getByRole('button', { name: 'Xác nhận yêu cầu xóa' }) as HTMLButtonElement
    fireEvent.change(screen.getByLabelText('Mật khẩu hiện tại', { selector: '#del-password' }), {
      target: { value: 'SecretPass123' },
    })
    for (const wrongPhrase of ['xoa tai khoan', 'XÓA TÀI KHOẢN', 'DELETE']) {
      fireEvent.change(screen.getByPlaceholderText('XOA TAI KHOAN'), { target: { value: wrongPhrase } })
      expect(submitBtn.disabled).toBe(true)
    }

    fireEvent.change(screen.getByPlaceholderText('XOA TAI KHOAN'), { target: { value: 'XOA TAI KHOAN' } })
    expect(submitBtn.disabled).toBe(false)
    fireEvent.click(submitBtn)

    await screen.findByText('Login Deletion')
    expect(getAuthSession().accessToken).toBeNull()
  })

  it('supports EMAIL_OTP step-up send and clears session after password change', async () => {
    seedSession(true)
    let sentStepUp = false
    fetchMock.mockImplementation(async (input) => {
      const url = reqUrl(input)
      const method = typeof input === 'string' || input instanceof URL ? 'GET' : input.method
      if (url.endsWith('/v1/users/me') && method === 'GET') {
        return jsonRes({
          userId: 'u-1',
          email: 'old@soa.vn',
          fullName: 'Người Dùng',
          phone: '0901234567',
          status: 'ACTIVE',
          roles: ['BUYER'],
          mfaEnabled: true,
          mfaMethod: 'EMAIL_OTP',
          createdAt: '2026-01-01T00:00:00Z',
        })
      }
      if (url.endsWith('/v1/users/me/2fa/stepup/send') && method === 'POST') {
        sentStepUp = true
        return jsonRes({
          message: 'Đã gửi mã xác thực 2FA qua email của bạn.',
          maskedEmail: 'ol***@soa.vn',
          expiresInSeconds: 300,
        })
      }
      if (url.endsWith('/v1/users/me/password') && method === 'PUT') {
        return jsonRes({ message: 'Đổi mật khẩu thành công.' })
      }
      return jsonRes({}, 404)
    })

    renderWithProviders(
      <Routes>
        <Route path="/account/profile" element={<ProfilePage />} />
        <Route path="/login" element={<div>Login PasswordChanged</div>} />
      </Routes>,
      ['/account/profile'],
    )

    fireEvent.click(await screen.findByRole('button', { name: 'Gửi mã OTP qua email' }))
    await screen.findByText('Đã gửi mã OTP tới ol***@soa.vn.')
    expect(sentStepUp).toBe(true)

    fireEvent.change(screen.getByLabelText('Mật khẩu hiện tại', { selector: '#pw-current' }), {
      target: { value: 'OldPass123' },
    })
    fireEvent.change(screen.getByLabelText('Mật khẩu mới', { selector: '#pw-new' }), {
      target: { value: 'NewPass456' },
    })
    fireEvent.change(screen.getByLabelText('Xác nhận mật khẩu mới', { selector: '#pw-confirm' }), {
      target: { value: 'NewPass456' },
    })
    fireEvent.change(screen.getByLabelText('Mã xác thực 2FA hoặc mã dự phòng'), {
      target: { value: '123456' },
    })
    fireEvent.click(screen.getByRole('button', { name: /Đổi mật khẩu/i }))

    await screen.findByText('Login PasswordChanged')
    expect(getAuthSession().accessToken).toBeNull()
  })

  it('shows pending deletion recovery dialog on login and restores account via recoveryToken', async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = reqUrl(input)
      if (url.endsWith('/v1/auth/login')) {
        return jsonRes({
          accessToken: '',
          refreshToken: '',
          tokenType: '',
          expiresIn: 0,
          pendingDeletion: true,
          scheduledPurgeAt: '2027-01-13T10:00:00Z',
          recoveryToken: 'rec-jwt-123',
          user: {
            userId: 'u-1',
            email: 'del@soa.vn',
            fullName: 'Del User',
            phone: '0901234567',
            status: 'PENDING_DELETION',
            roles: ['BUYER'],
            createdAt: '2026-01-01T00:00:00Z',
          },
        })
      }
      if (url.endsWith('/v1/users/me/cancel-deletion')) {
        return jsonRes({ status: 'ACTIVE', message: 'Đã khôi phục tài khoản.' })
      }
      return jsonRes({}, 404)
    })

    renderWithProviders(<LoginPage />, ['/login'])
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'del@soa.vn' } })
    fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: 'SecretPass123' } })
    fireEvent.click(screen.getByRole('button', { name: /Đăng nhập/i }))

    await screen.findByText('Tài khoản đang chờ xóa')
    expect(screen.getByText('13/01/2027')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Hủy yêu cầu xóa & khôi phục tài khoản' }))

    await waitFor(() => {
      expect(screen.getByText(/Đã hủy yêu cầu xóa và khôi phục tài khoản/i)).toBeTruthy()
    })
  })
})
