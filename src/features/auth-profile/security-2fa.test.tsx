// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter, Route, RouterProvider, Routes, createMemoryRouter } from 'react-router'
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

import { RequireAuth } from '@/app/guards'
import { clearAuthSession, getAuthSession, setAuthSession } from '@/lib/auth/session'
import i18n from '@/lib/i18n'
import { LoginPage } from './pages/LoginPage'
import { SecurityPage } from './pages/SecurityPage'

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

describe('Phase 1 — 2FA / MFA Security Flows', () => {
  it('completes 2-step login with backup code toggle and EMAIL_OTP resend button', async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = reqUrl(input)
      if (url.endsWith('/v1/auth/login')) {
        return jsonRes({
          accessToken: '',
          refreshToken: '',
          tokenType: '',
          expiresIn: 0,
          mfaRequired: true,
          challengeToken: 'ch-123',
          mfaMethod: 'EMAIL_OTP',
          challengeExpiresInSeconds: 300,
        })
      }
      if (url.endsWith('/v1/auth/2fa/verify')) {
        return jsonRes({
          accessToken: 'jwt-verified',
          refreshToken: 'rt-verified',
          tokenType: 'Bearer',
          expiresIn: 900,
          user: {
            userId: 'u-1',
            email: 'buyer@soa.vn',
            fullName: 'Buyer',
            phone: '0901234567',
            status: 'ACTIVE',
            roles: ['BUYER'],
            mfaEnabled: true,
            mfaMethod: 'EMAIL_OTP',
            createdAt: '2026-01-01T00:00:00Z',
          },
        })
      }
      return jsonRes({}, 404)
    })

    renderWithProviders(
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/" element={<div>Trang chủ</div>} />
      </Routes>,
      ['/login'],
    )

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'buyer@soa.vn' } })
    fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: 'SecretPass123' } })
    fireEvent.click(screen.getByRole('button', { name: /Đăng nhập/i }))

    await screen.findByText('Xác thực 2 bước (2FA)')
    expect(screen.getByText(/Gửi lại sau 60s/i)).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Dùng mã dự phòng' }))
    fireEvent.change(screen.getByLabelText('Mã dự phòng'), { target: { value: 'ABCD-EFGH' } })
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận đăng nhập' }))

    await waitFor(() => {
      expect(getAuthSession().accessToken).toBe('jwt-verified')
    })
  })

  it('redirects user with mfaSetupRequired to /account/security?setup=required', async () => {
    setAuthSession({
      accessToken: 'jwt-setup-req',
      refreshToken: 'rt-1',
      mfaSetupRequired: true,
      user: {
        userId: 'adm-1',
        email: 'admin@soa.vn',
        fullName: 'Admin',
        phone: '0901234567',
        status: 'ACTIVE',
        roles: ['ADMINISTRATOR'],
        mfaEnabled: false,
        createdAt: '2026-01-01T00:00:00Z',
      },
    })

    const router = createMemoryRouter(
      [
        {
          element: <RequireAuth />,
          children: [
            { path: '/account/profile', element: <div>Profile</div> },
            { path: '/account/security', element: <div>Security Setup</div> },
          ],
        },
      ],
      { initialEntries: ['/account/profile'] },
    )
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={qc}>
        <I18nextProvider i18n={i18n}>
          <RouterProvider router={router} />
        </I18nextProvider>
      </QueryClientProvider>,
    )

    await screen.findByText('Security Setup')
    expect(router.state.location.pathname + router.state.location.search).toBe('/account/security?setup=required')
  })

  it('renders local inline SVG QR (no external URL), displays one-time backup codes, and locks disable for mandatory role', async () => {
    setAuthSession({
      accessToken: 'jwt-adm',
      refreshToken: 'rt-adm',
      mfaSetupRequired: true,
      user: {
        userId: 'adm-1',
        email: 'admin@soa.vn',
        fullName: 'Admin',
        phone: '0901234567',
        status: 'ACTIVE',
        roles: ['ADMINISTRATOR'],
        mfaEnabled: false,
        createdAt: '2026-01-01T00:00:00Z',
      },
    })

    let enabled = false
    fetchMock.mockImplementation(async (input) => {
      const url = reqUrl(input)
      if (url.endsWith('/v1/users/me/2fa/status')) {
        return jsonRes({
          enabled,
          methods: enabled ? ['TOTP', 'BACKUP_CODE'] : [],
          primaryMethod: enabled ? 'TOTP' : undefined,
          mandatory: true,
          backupCodesRemaining: enabled ? 10 : 0,
        })
      }
      if (url.endsWith('/v1/users/me/2fa/setup')) {
        return jsonRes({
          setupId: 'setup-1',
          method: 'TOTP',
          secret: 'JBSWY3DPEHPK3PXP',
          otpauthUrl: 'otpauth://totp/SOA-Market:admin@soa.vn?secret=JBSWY3DPEHPK3PXP&issuer=SOA-Market',
          expiresAt: '2026-12-30T14:00:00Z',
        })
      }
      if (url.endsWith('/v1/users/me/2fa/confirm')) {
        enabled = true
        return jsonRes({
          backupCodes: ['AAAA-BBBB', 'CCCC-DDDD', 'EEEE-FFFF', 'GGGG-HHHH', 'JJJJ-KKKK', 'LLLL-MMMM', 'NNNN-PPPP', 'QQQQ-RRRR', 'SSSS-TTTT', 'UUUU-VVVV'],
          generatedAt: '2026-12-30T13:50:00Z',
          accessToken: 'jwt-upgraded',
          refreshToken: 'rt-upgraded',
          tokenType: 'Bearer',
          expiresIn: 900,
        })
      }
      return jsonRes({}, 404)
    })

    renderWithProviders(<SecurityPage />, ['/account/security?setup=required'])

    await screen.findByText('Bắt buộc thiết lập xác thực 2 bước (2FA)')
    fireEvent.click(await screen.findByRole('button', { name: /Ứng dụng xác thực \(TOTP\)/i }))

    const qr = await screen.findByTestId('local-totp-qr')
    await waitFor(() => {
      expect(qr.querySelector('svg')).not.toBeNull()
    })
    expect(qr.querySelector('img')).toBeNull()
    expect(qr.innerHTML.replace('http://www.w3.org/2000/svg', '')).not.toContain('http')
    expect(screen.getByText('JBSWY3DPEHPK3PXP')).toBeTruthy()

    fireEvent.change(screen.getByLabelText('Nhập mã 6 chữ số để xác nhận kích hoạt'), {
      target: { value: '123456' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận & Kích hoạt 2FA' }))

    await screen.findByText('Mã dự phòng 2FA (chỉ hiển thị một lần)')
    expect(screen.getByText('AAAA-BBBB')).toBeTruthy()
    expect(getAuthSession().mfaSetupRequired).toBe(false)
    expect(getAuthSession().accessToken).toBe('jwt-upgraded')

    fireEvent.click(screen.getByRole('button', { name: 'Tôi đã lưu mã' }))
    const disableBtn = await screen.findByRole('button', { name: 'Tắt 2FA' })
    expect((disableBtn as HTMLButtonElement).disabled).toBe(true)

    // Re-setting up active 2FA must open step-up dialog instead of calling /setup directly.
    fireEvent.click(screen.getByRole('button', { name: /Ứng dụng xác thực \(TOTP\)/i }))
    await screen.findByText('Xác minh để thiết lập lại 2FA')
  })

  it('shows remaining attempts warning on invalid 2FA code and keeps cancel-deletion errors inside dialog', async () => {
    let mode: 'mfa' | 'pending' = 'mfa'
    fetchMock.mockImplementation(async (input) => {
      const url = reqUrl(input)
      if (url.endsWith('/v1/auth/login')) {
        if (mode === 'mfa') {
          return jsonRes({
            accessToken: '',
            refreshToken: '',
            tokenType: '',
            expiresIn: 0,
            mfaRequired: true,
            challengeToken: 'ch-warn',
            mfaMethod: 'TOTP',
          })
        }
        return jsonRes({
          accessToken: '',
          refreshToken: '',
          tokenType: '',
          expiresIn: 0,
          pendingDeletion: true,
          scheduledPurgeAt: '2027-01-13T10:00:00Z',
          recoveryToken: 'rec-err',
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
      if (url.endsWith('/v1/auth/2fa/verify')) {
        return jsonRes(
          {
            code: 'INVALID_MFA_CODE',
            message: 'Mã xác thực 2FA không chính xác. Còn 4 lần thử.',
            details: [{ field: 'remainingAttempts', reason: '4' }],
          },
          403,
        )
      }
      if (url.endsWith('/v1/users/me/cancel-deletion')) {
        return jsonRes({ code: 'DELETION_GRACE_EXPIRED', message: 'Thời gian ân hạn đã hết.' }, 409)
      }
      return jsonRes({}, 404)
    })

    renderWithProviders(<LoginPage />, ['/login'])
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'buyer@soa.vn' } })
    fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: 'SecretPass123' } })
    fireEvent.click(screen.getByRole('button', { name: /Đăng nhập/i }))

    await screen.findByText('Xác thực 2 bước (2FA)')
    fireEvent.change(screen.getByLabelText('Mã xác thực 2FA'), { target: { value: '000000' } })
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận đăng nhập' }))
    await screen.findByText(/lần thử trước khi phiên xác thực bị hủy/i)

    cleanup()
    mode = 'pending'
    renderWithProviders(<LoginPage />, ['/login'])
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'del@soa.vn' } })
    fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: 'SecretPass123' } })
    fireEvent.click(screen.getByRole('button', { name: /Đăng nhập/i }))

    await screen.findByText('Tài khoản đang chờ xóa')
    fireEvent.click(screen.getByRole('button', { name: 'Hủy yêu cầu xóa & khôi phục tài khoản' }))
    const dialog = screen.getByRole('dialog')
    await waitFor(() => {
      expect(dialog.textContent).toContain('Thời gian ân hạn đã hết.')
    })
  })

  it('shows ServiceFallbackBanner when 2FA status query fails instead of fake disabled state', async () => {
    setAuthSession({
      accessToken: 'jwt-err',
      refreshToken: 'rt-err',
      user: {
        userId: 'u-1',
        email: 'buyer@soa.vn',
        fullName: 'Buyer',
        phone: '0901234567',
        status: 'ACTIVE',
        roles: ['BUYER'],
        mfaEnabled: false,
        createdAt: '2026-01-01T00:00:00Z',
      },
    })
    fetchMock.mockImplementation(async () => jsonRes({ code: 'INTERNAL_ERROR', message: 'Boom' }, 503))

    renderWithProviders(<SecurityPage />, ['/account/security'])
    await screen.findByText('Không thể tải trạng thái bảo mật 2FA lúc này.')
    expect(screen.queryByText('Chưa bật')).toBeNull()
  })
})
