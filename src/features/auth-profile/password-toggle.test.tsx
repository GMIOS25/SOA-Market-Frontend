// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import i18n from '@/lib/i18n'
import * as authApi from './api'
import { LoginPage } from './pages/LoginPage'
import { ProfilePage } from './pages/ProfilePage'
import { RegisterPage } from './pages/RegisterPage'
import { clearAuthSession, setAuthSession } from './session'

vi.mock('./api', async () => {
  const actual = await vi.importActual<typeof import('./api')>('./api')
  return {
    ...actual,
    apiLogin: vi.fn(),
    apiRegister: vi.fn(),
    apiChangePassword: vi.fn(),
    apiGetMe: vi.fn(),
    apiUpdateMe: vi.fn(),
    apiLogout: vi.fn(),
    apiResetPassword: vi.fn(),
  }
})

const mockedApiLogin = vi.mocked(authApi.apiLogin)
const mockedApiRegister = vi.mocked(authApi.apiRegister)
const mockedApiChangePassword = vi.mocked(authApi.apiChangePassword)
const mockedApiGetMe = vi.mocked(authApi.apiGetMe)

const TEST_USER = {
  userId: 'u-1',
  email: 'buyer@example.com',
  fullName: 'Nguyen Van A',
  phone: '0901234567',
  status: 'ACTIVE' as const,
  roles: ['BUYER'],
  mfaEnabled: false,
  createdAt: '2026-11-23T00:00:00Z',
}

function renderPage(element: React.ReactElement, initialEntries: string[]) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <MemoryRouter initialEntries={initialEntries}>{element}</MemoryRouter>
      </I18nextProvider>
    </QueryClientProvider>,
  )
}

function storageContains(storage: Storage, needle: string): boolean {
  for (let i = 0; i < storage.length; i += 1) {
    const key = storage.key(i)
    if (key === null) continue
    const value = storage.getItem(key) ?? ''
    if (key.includes(needle) || value.includes(needle)) return true
  }
  return false
}

beforeEach(() => {
  vi.clearAllMocks()
  clearAuthSession()
  localStorage.clear()
  sessionStorage.clear()
})

afterEach(() => {
  cleanup()
  clearAuthSession()
  localStorage.clear()
  sessionStorage.clear()
  vi.restoreAllMocks()
})

describe('REQ-QOL-001 password visibility toggle', () => {
  it('AC1: defaults all password fields on /login and /register to hidden', () => {
    const loginView = renderPage(<LoginPage />, ['/login'])
    const loginPassword = screen.getByLabelText('Mật khẩu') as HTMLInputElement
    const loginToggle = screen.getByRole('button', { name: 'Hiện mật khẩu' })
    expect(loginPassword.type).toBe('password')
    expect(loginToggle.getAttribute('aria-pressed')).toBe('false')
    loginView.unmount()

    renderPage(<RegisterPage />, ['/register'])
    const regPassword = screen.getByLabelText('Mật khẩu') as HTMLInputElement
    const regConfirm = screen.getByLabelText('Xác nhận mật khẩu') as HTMLInputElement
    const regToggles = screen.getAllByRole('button', { name: 'Hiện mật khẩu' })

    expect(regPassword.type).toBe('password')
    expect(regConfirm.type).toBe('password')
    expect(regToggles).toHaveLength(2)
    for (const toggle of regToggles) {
      expect(toggle.getAttribute('aria-pressed')).toBe('false')
    }
  })

  it('AC2 & E1: toggles visibility on /login and /register without losing value or submitting', async () => {
    const user = userEvent.setup()

    const loginView = renderPage(<LoginPage />, ['/login'])
    const loginPassword = screen.getByLabelText('Mật khẩu') as HTMLInputElement
    await user.type(loginPassword, 'LoginPass123')

    const loginToggle = document.getElementById('login-password-toggle') as HTMLButtonElement
    await user.click(loginToggle)
    expect(loginPassword.type).toBe('text')
    expect(loginPassword.value).toBe('LoginPass123')
    expect(loginToggle.getAttribute('aria-label')).toBe('Ẩn mật khẩu')
    expect(loginToggle.getAttribute('aria-pressed')).toBe('true')
    expect(mockedApiLogin).not.toHaveBeenCalled()

    await user.click(loginToggle)
    expect(loginPassword.type).toBe('password')
    expect(loginPassword.value).toBe('LoginPass123')
    expect(loginToggle.getAttribute('aria-label')).toBe('Hiện mật khẩu')
    expect(loginToggle.getAttribute('aria-pressed')).toBe('false')
    expect(mockedApiLogin).not.toHaveBeenCalled()
    loginView.unmount()

    renderPage(<RegisterPage />, ['/register'])
    const regPassword = screen.getByLabelText('Mật khẩu') as HTMLInputElement
    const regConfirm = screen.getByLabelText('Xác nhận mật khẩu') as HTMLInputElement
    await user.type(regPassword, 'RegPass123')
    await user.type(regConfirm, 'RegPass123')

    const regPasswordToggle = document.getElementById('reg-password-toggle') as HTMLButtonElement
    const regConfirmToggle = document.getElementById('reg-confirmPassword-toggle') as HTMLButtonElement

    await user.click(regPasswordToggle)
    expect(regPassword.type).toBe('text')
    expect(regPassword.value).toBe('RegPass123')
    expect(regPasswordToggle.getAttribute('aria-label')).toBe('Ẩn mật khẩu')
    expect(regPasswordToggle.getAttribute('aria-pressed')).toBe('true')

    await user.click(regConfirmToggle)
    expect(regConfirm.type).toBe('text')
    expect(regConfirm.value).toBe('RegPass123')
    expect(regConfirmToggle.getAttribute('aria-label')).toBe('Ẩn mật khẩu')
    expect(regConfirmToggle.getAttribute('aria-pressed')).toBe('true')
    expect(mockedApiRegister).not.toHaveBeenCalled()
  })

  it('AC3: toggles Mật khẩu and Xác nhận mật khẩu independently on /register', async () => {
    const user = userEvent.setup()
    renderPage(<RegisterPage />, ['/register'])

    const regPassword = screen.getByLabelText('Mật khẩu') as HTMLInputElement
    const regConfirm = screen.getByLabelText('Xác nhận mật khẩu') as HTMLInputElement
    const regPasswordToggle = document.getElementById('reg-password-toggle') as HTMLButtonElement
    const regConfirmToggle = document.getElementById('reg-confirmPassword-toggle') as HTMLButtonElement

    await user.click(regPasswordToggle)
    expect(regPassword.type).toBe('text')
    expect(regConfirm.type).toBe('password')
    expect(regConfirmToggle.getAttribute('aria-pressed')).toBe('false')

    await user.click(regConfirmToggle)
    expect(regPassword.type).toBe('text')
    expect(regConfirm.type).toBe('text')

    await user.click(regPasswordToggle)
    expect(regPassword.type).toBe('password')
    expect(regConfirm.type).toBe('text')
    expect(regPasswordToggle.getAttribute('aria-pressed')).toBe('false')
    expect(regConfirmToggle.getAttribute('aria-pressed')).toBe('true')
  })

  it('AC4 & A1: supports keyboard Tab, Enter, Space and exposes distinct IDs with Vietnamese labels', async () => {
    const user = userEvent.setup()

    const loginView = renderPage(<LoginPage />, ['/login'])
    const loginPassword = screen.getByLabelText('Mật khẩu') as HTMLInputElement
    const loginToggle = document.getElementById('login-password-toggle') as HTMLButtonElement
    loginPassword.focus()
    await user.tab()
    expect(document.activeElement).toBe(loginToggle)

    await user.keyboard('{Enter}')
    expect(loginPassword.type).toBe('text')
    expect(loginToggle.getAttribute('aria-label')).toBe('Ẩn mật khẩu')
    expect(mockedApiLogin).not.toHaveBeenCalled()

    await user.keyboard(' ')
    expect(loginPassword.type).toBe('password')
    expect(loginToggle.getAttribute('aria-label')).toBe('Hiện mật khẩu')
    expect(mockedApiLogin).not.toHaveBeenCalled()
    loginView.unmount()

    renderPage(<RegisterPage />, ['/register'])
    const regPassword = screen.getByLabelText('Mật khẩu') as HTMLInputElement
    const regConfirm = screen.getByLabelText('Xác nhận mật khẩu') as HTMLInputElement
    const regPasswordToggle = document.getElementById('reg-password-toggle') as HTMLButtonElement
    const regConfirmToggle = document.getElementById('reg-confirmPassword-toggle') as HTMLButtonElement

    expect(regPasswordToggle.id).not.toBe(regConfirmToggle.id)
    expect(regPasswordToggle.getAttribute('aria-label')).toBe('Hiện mật khẩu')
    expect(regConfirmToggle.getAttribute('aria-label')).toBe('Hiện mật khẩu')

    regPassword.focus()
    await user.tab()
    expect(document.activeElement).toBe(regPasswordToggle)
    await user.keyboard('{Enter}')
    expect(regPassword.type).toBe('text')
    expect(regConfirm.type).toBe('password')

    regConfirm.focus()
    await user.tab()
    expect(document.activeElement).toBe(regConfirmToggle)
    await user.keyboard(' ')
    expect(regConfirm.type).toBe('text')
    expect(mockedApiRegister).not.toHaveBeenCalled()
  })

  it('E2: resets visibility to hidden on remount and after completing form submission', async () => {
    const user = userEvent.setup()

    // Remount LoginPage resets visibility
    const firstLogin = renderPage(<LoginPage />, ['/login'])
    await user.click(document.getElementById('login-password-toggle') as HTMLButtonElement)
    expect((screen.getByLabelText('Mật khẩu') as HTMLInputElement).type).toBe('text')
    firstLogin.unmount()

    // LoginPage: failed submit resets to password
    const secondLogin = renderPage(<LoginPage />, ['/login'])
    const loginPw = screen.getByLabelText('Mật khẩu') as HTMLInputElement
    expect(loginPw.type).toBe('password')
    mockedApiLogin.mockRejectedValueOnce(
      new authApi.AuthApiError({
        status: 401,
        code: 'INVALID_CREDENTIALS',
        message: 'Sai thông tin đăng nhập.',
        details: [],
      }),
    )
    await user.type(screen.getByLabelText('Email'), 'buyer@example.com')
    await user.type(loginPw, 'WrongPass123')
    await user.click(document.getElementById('login-password-toggle') as HTMLButtonElement)
    expect(loginPw.type).toBe('text')
    await user.click(screen.getByRole('button', { name: 'Đăng nhập' }))
    await waitFor(() => expect(mockedApiLogin).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(loginPw.type).toBe('password'))

    // LoginPage: successful submit resets to password
    mockedApiLogin.mockResolvedValueOnce({
      accessToken: 'jwt-1',
      refreshToken: 'rt-1',
      user: TEST_USER,
    } as Awaited<ReturnType<typeof authApi.apiLogin>>)
    await user.click(document.getElementById('login-password-toggle') as HTMLButtonElement)
    expect(loginPw.type).toBe('text')
    await user.click(screen.getByRole('button', { name: 'Đăng nhập' }))
    await waitFor(() => expect(mockedApiLogin).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(loginPw.type).toBe('password'))
    secondLogin.unmount()

    // Remount RegisterPage resets visibility
    const firstReg = renderPage(<RegisterPage />, ['/register'])
    await user.click(document.getElementById('reg-password-toggle') as HTMLButtonElement)
    await user.click(document.getElementById('reg-confirmPassword-toggle') as HTMLButtonElement)
    expect((screen.getByLabelText('Mật khẩu') as HTMLInputElement).type).toBe('text')
    expect((screen.getByLabelText('Xác nhận mật khẩu') as HTMLInputElement).type).toBe('text')
    firstReg.unmount()

    // RegisterPage: failed & successful submit reset both inputs to password
    const secondReg = renderPage(<RegisterPage />, ['/register'])
    const regPw = screen.getByLabelText('Mật khẩu') as HTMLInputElement
    const regConfirm = screen.getByLabelText('Xác nhận mật khẩu') as HTMLInputElement
    expect(regPw.type).toBe('password')
    expect(regConfirm.type).toBe('password')

    await user.type(screen.getByLabelText('Họ và tên'), 'Nguyen Van A')
    await user.type(screen.getByLabelText('Email'), 'buyer@example.com')
    await user.type(screen.getByLabelText('Số điện thoại'), '0901234567')
    await user.type(regPw, 'StrongPass123')
    await user.type(regConfirm, 'StrongPass123')
    await user.click(screen.getByLabelText(/Nghị định 13\/2023/))

    mockedApiRegister.mockRejectedValueOnce(
      new authApi.AuthApiError({
        status: 409,
        code: 'EMAIL_EXISTS',
        message: 'Email đã tồn tại.',
        details: [],
      }),
    )
    await user.click(document.getElementById('reg-password-toggle') as HTMLButtonElement)
    await user.click(document.getElementById('reg-confirmPassword-toggle') as HTMLButtonElement)
    expect(regPw.type).toBe('text')
    expect(regConfirm.type).toBe('text')
    await user.click(screen.getByRole('button', { name: 'Đăng ký' }))
    await waitFor(() => expect(mockedApiRegister).toHaveBeenCalledTimes(1))
    await waitFor(() => {
      expect(regPw.type).toBe('password')
      expect(regConfirm.type).toBe('password')
    })

    mockedApiRegister.mockResolvedValueOnce({} as Awaited<ReturnType<typeof authApi.apiRegister>>)
    await user.click(document.getElementById('reg-password-toggle') as HTMLButtonElement)
    await user.click(document.getElementById('reg-confirmPassword-toggle') as HTMLButtonElement)
    expect(regPw.type).toBe('text')
    expect(regConfirm.type).toBe('text')
    await user.click(screen.getByRole('button', { name: 'Đăng ký' }))
    await waitFor(() => expect(mockedApiRegister).toHaveBeenCalledTimes(2))
    await waitFor(() => {
      expect(regPw.type).toBe('password')
      expect(regConfirm.type).toBe('password')
    })
    secondReg.unmount()

    // ProfilePage: change password submit resets all 3 inputs to password
    setAuthSession({ accessToken: 'jwt-active', refreshToken: 'rt-active', user: TEST_USER })
    mockedApiGetMe.mockResolvedValue(TEST_USER)
    mockedApiChangePassword.mockResolvedValueOnce({} as Awaited<ReturnType<typeof authApi.apiChangePassword>>)

    renderPage(<ProfilePage />, ['/account/profile'])
    const currentPw = (await screen.findByLabelText('Mật khẩu hiện tại')) as HTMLInputElement
    const newPw = screen.getByLabelText('Mật khẩu mới') as HTMLInputElement
    const confirmPw = screen.getByLabelText('Xác nhận mật khẩu mới') as HTMLInputElement

    await user.type(currentPw, 'OldPass123')
    await user.type(newPw, 'NewPass123')
    await user.type(confirmPw, 'NewPass123')

    await user.click(document.getElementById('pw-current-toggle') as HTMLButtonElement)
    await user.click(document.getElementById('pw-new-toggle') as HTMLButtonElement)
    await user.click(document.getElementById('pw-confirm-toggle') as HTMLButtonElement)
    expect(currentPw.type).toBe('text')
    expect(newPw.type).toBe('text')
    expect(confirmPw.type).toBe('text')

    await user.click(screen.getByRole('button', { name: 'Đổi mật khẩu' }))
    await waitFor(() => expect(mockedApiChangePassword).toHaveBeenCalledTimes(1))
    await waitFor(() => {
      expect(currentPw.type).toBe('password')
      expect(newPw.type).toBe('password')
      expect(confirmPw.type).toBe('password')
    })
  })

  it('E3: never leaks plaintext password to storage, URL, or console logs while visible', async () => {
    const user = userEvent.setup()
    const secret = 'SuperSecretPass999'
    const logSpies = [
      vi.spyOn(console, 'log').mockImplementation(() => undefined),
      vi.spyOn(console, 'info').mockImplementation(() => undefined),
      vi.spyOn(console, 'debug').mockImplementation(() => undefined),
      vi.spyOn(console, 'warn').mockImplementation(() => undefined),
      vi.spyOn(console, 'error').mockImplementation(() => undefined),
    ]

    mockedApiLogin.mockResolvedValueOnce({
      accessToken: 'jwt-safe',
      refreshToken: 'rt-safe',
      user: TEST_USER,
    } as Awaited<ReturnType<typeof authApi.apiLogin>>)

    renderPage(<LoginPage />, ['/login'])
    const emailInput = screen.getByLabelText('Email')
    const passwordInput = screen.getByLabelText('Mật khẩu') as HTMLInputElement

    await user.type(emailInput, 'buyer@example.com')
    await user.type(passwordInput, secret)
    await user.click(document.getElementById('login-password-toggle') as HTMLButtonElement)
    expect(passwordInput.type).toBe('text')

    await user.click(screen.getByRole('button', { name: 'Đăng nhập' }))
    await waitFor(() => expect(mockedApiLogin).toHaveBeenCalledTimes(1))

    expect(storageContains(localStorage, secret)).toBe(false)
    expect(storageContains(sessionStorage, secret)).toBe(false)
    expect(window.location.href).not.toContain(secret)
    for (const spy of logSpies) {
      for (const call of spy.mock.calls) {
        expect(JSON.stringify(call)).not.toContain(secret)
      }
    }
  })
})
