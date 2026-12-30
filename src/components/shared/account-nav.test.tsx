// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'
import { clearAuthSession, setAuthSession } from '@/lib/auth/session'
import i18n from '@/lib/i18n'
import { extractNotificationCode, formatNotificationTime } from '@/features/notifications/helpers'
import { AccountNav } from './account-nav'

afterEach(() => {
  cleanup()
  clearAuthSession()
})

function loginAs(roles: string[]) {
  setAuthSession({
    accessToken: 'jwt',
    refreshToken: 'rt',
    user: {
      userId: 'u-1',
      email: 'u@soa.vn',
      fullName: 'Người dùng',
      phone: '0901234567',
      status: 'ACTIVE',
      roles,
      createdAt: '2026-01-01T00:00:00Z',
    },
  })
}

describe('AccountNav & notification helpers (REQ-QOL-013)', () => {
  it('renders all 7 links for BUYER and marks active route', () => {
    loginAs(['BUYER'])
    render(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter initialEntries={['/account/orders/123']}>
          <AccountNav />
        </MemoryRouter>
      </I18nextProvider>,
    )

    const links = screen.getAllByRole('link')
    expect(links).toHaveLength(7)
    expect(links.map((l) => l.getAttribute('href'))).toEqual([
      '/account/profile',
      '/account/addresses',
      '/account/orders',
      '/account/reviews',
      '/account/complaints',
      '/account/notifications',
      '/account/security',
    ])
    expect(screen.getByRole('link', { name: 'Đơn hàng của tôi' }).getAttribute('aria-current')).toBe('page')
  })

  it('hides buyer-only links for accounts without BUYER role', () => {
    loginAs(['ADMINISTRATOR'])
    render(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter initialEntries={['/account/profile']}>
          <AccountNav />
        </MemoryRouter>
      </I18nextProvider>,
    )

    expect(screen.getAllByRole('link').map((l) => l.getAttribute('href'))).toEqual([
      '/account/profile',
      '/account/addresses',
      '/account/notifications',
      '/account/security',
    ])
  })

  it('extracts order/package/complaint/tracking codes and formats relative Vietnamese timestamps', () => {
    expect(extractNotificationCode('Đã tạo vận đơn LY4VAL', 'Gói hàng đang trên đường')).toBe('LY4VAL')
    expect(extractNotificationCode('Cập nhật đơn hàng ORD-20261225-03F662')).toBe('ORD-20261225-03F662')
    expect(extractNotificationCode('Gói SO-20261225-03F662-2 đã giao')).toBe('SO-20261225-03F662-2')
    expect(extractNotificationCode('Thông báo hệ thống')).toBeNull()

    const now = new Date('2026-12-25T10:00:00Z')
    expect(formatNotificationTime('2026-12-25T09:55:00Z', now)).toMatch(/5 phút/)
    // 2026-12-23T06:38:00Z == 23/12 13:38 in Asia/Ho_Chi_Minh (UTC+7)
    expect(formatNotificationTime('2026-12-23T06:38:00Z', now)).toBe('23/12 13:38')
  })
})
