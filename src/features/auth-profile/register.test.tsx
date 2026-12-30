// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/env', () => ({ env: { apiBaseUrl: 'http://api.test', demoMode: false } }))

import i18n from '@/lib/i18n'
import { RegisterPage } from './pages/RegisterPage'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('RegisterPage consent feedback (REQ-QOL-011)', () => {
  it('keeps submit clickable and displays a clear NĐ 13/2023/NĐ-CP message when consent is unchecked', async () => {
    const user = userEvent.setup()
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={qc}>
        <I18nextProvider i18n={i18n}>
          <MemoryRouter initialEntries={['/register']}>
            <RegisterPage />
          </MemoryRouter>
        </I18nextProvider>
      </QueryClientProvider>,
    )

    const submitBtn = screen.getByRole('button', { name: 'Đăng ký' }) as HTMLButtonElement
    expect(submitBtn.disabled).toBe(false)
    expect(screen.getByText(/Bắt buộc tích chọn để hoàn tất đăng ký/)).toBeTruthy()

    await user.type(screen.getByLabelText('Họ và tên'), 'Nguyễn Văn Test')
    await user.type(screen.getByLabelText('Email'), 'test@soa.vn')
    await user.type(screen.getByLabelText('Số điện thoại'), '0901234567')
    await user.type(screen.getByLabelText('Mật khẩu'), 'StrongPass123')
    await user.type(screen.getByLabelText('Xác nhận mật khẩu'), 'StrongPass123')
    await user.click(submitBtn)

    expect(
      await screen.findByText('Vui lòng đồng ý với Chính sách bảo vệ dữ liệu cá nhân (NĐ 13/2023/NĐ-CP) để tiếp tục.'),
    ).toBeTruthy()
    expect(fetchSpy).not.toHaveBeenCalled()
  })
})
