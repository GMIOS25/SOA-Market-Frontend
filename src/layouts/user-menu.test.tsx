// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'
import '@/lib/i18n'
import { UserMenu } from './UserMenu'

afterEach(() => cleanup())

const user = (roles: string[]) => ({
  userId: 'u-1',
  email: 'khanh@soa.vn',
  fullName: 'Nguyễn Nhật Khánh',
  phone: '0901234567',
  status: 'ACTIVE',
  roles,
  createdAt: '',
})

describe('UserMenu trigger', () => {
  it('has an accessible name that contains the visible role label (WCAG 2.5.3)', () => {
    render(
      <MemoryRouter>
        <UserMenu user={user(['ADMINISTRATOR'])} variant="ops" />
      </MemoryRouter>,
    )
    const trigger = screen.getByRole('button', { name: 'Tài khoản Quản trị viên' })
    expect(trigger.hasAttribute('aria-label')).toBe(false)
  })

  it('shows CS complaints shortcut and hides buyer/seller links for pure CS role', async () => {
    render(
      <MemoryRouter>
        <UserMenu user={user(['CS'])} variant="buyer" />
      </MemoryRouter>,
    )
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Tài khoản CSKH' }))
    expect(await screen.findByRole('menuitem', { name: 'Hàng chờ khiếu nại' })).toBeTruthy()
    expect(screen.queryByRole('menuitem', { name: 'Đăng ký bán hàng' })).toBeNull()
    expect(screen.queryByRole('menuitem', { name: 'Kênh Người bán' })).toBeNull()
    expect(screen.queryByRole('menuitem', { name: 'Đơn hàng của tôi' })).toBeNull()
  })

  it('shows admin dashboard and storefront shortcuts for ADMINISTRATOR role', async () => {
    render(
      <MemoryRouter>
        <UserMenu user={user(['ADMINISTRATOR'])} variant="buyer" />
      </MemoryRouter>,
    )
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Tài khoản Quản trị viên' }))
    expect(await screen.findByRole('menuitem', { name: 'Bảng điều khiển Quản trị' })).toBeTruthy()
    expect(screen.getByRole('menuitem', { name: 'Về sàn mua sắm' })).toBeTruthy()
  })
})
