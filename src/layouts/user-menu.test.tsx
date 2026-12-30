// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import '@/lib/i18n'
import { TooltipProvider } from '@/components/ui/tooltip'
import { clearAuthSession, setAuthSession } from '@/lib/auth/session'
import { BuyerLayout } from './BuyerLayout'
import { UserMenu } from './UserMenu'

afterEach(() => {
  cleanup()
  clearAuthSession()
  vi.restoreAllMocks()
})

const user = (roles: string[]) => ({
  userId: 'u-1',
  email: 'khanh@soa.vn',
  fullName: 'Nguyễn Nhật Khánh',
  phone: '0901234567',
  status: 'ACTIVE',
  roles,
  createdAt: '',
})

function renderBuyerLayout(roles: string[] | null) {
  vi.spyOn(globalThis, 'fetch').mockImplementation(
    async () => new Response(JSON.stringify({ data: [], pagination: { page: 1, pageSize: 20, totalItems: 0, totalPages: 0 }, unreadCount: 0 }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }),
  )
  if (roles) {
    setAuthSession({
      accessToken: 'jwt-test',
      refreshToken: 'rt-test',
      user: user(roles),
    })
  } else {
    clearAuthSession()
  }
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <TooltipProvider>
        <MemoryRouter initialEntries={['/']}>
          <Routes>
            <Route element={<BuyerLayout />}>
              <Route path="/" element={<p>STOREFRONT</p>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </TooltipProvider>
    </QueryClientProvider>,
  )
}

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
    expect(screen.queryByRole('menuitem', { name: 'Sổ địa chỉ' })).toBeNull()
    expect(screen.queryByRole('menuitem', { name: 'Đánh giá của tôi' })).toBeNull()
    expect(screen.queryByRole('menuitem', { name: 'Khiếu nại của tôi' })).toBeNull()
  })

  it('shows admin dashboard and storefront shortcuts while hiding buyer/seller links for pure ADMINISTRATOR role', async () => {
    render(
      <MemoryRouter>
        <UserMenu user={user(['ADMINISTRATOR'])} variant="buyer" />
      </MemoryRouter>,
    )
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Tài khoản Quản trị viên' }))
    expect(await screen.findByRole('menuitem', { name: 'Bảng điều khiển Quản trị' })).toBeTruthy()
    expect(screen.getByRole('menuitem', { name: 'Về sàn mua sắm' })).toBeTruthy()
    expect(screen.queryByRole('menuitem', { name: 'Sổ địa chỉ' })).toBeNull()
    expect(screen.queryByRole('menuitem', { name: 'Đơn hàng của tôi' })).toBeNull()
    expect(screen.queryByRole('menuitem', { name: 'Đánh giá của tôi' })).toBeNull()
    expect(screen.queryByRole('menuitem', { name: 'Khiếu nại của tôi' })).toBeNull()
    expect(screen.queryByRole('menuitem', { name: 'Đăng ký bán hàng' })).toBeNull()
    expect(screen.queryByRole('menuitem', { name: 'Kênh Người bán' })).toBeNull()
  })

  it('keeps buyer account shortcuts for dual BUYER + ADMINISTRATOR accounts', async () => {
    render(
      <MemoryRouter>
        <UserMenu user={user(['BUYER', 'ADMINISTRATOR'])} variant="buyer" />
      </MemoryRouter>,
    )
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Tài khoản Quản trị viên' }))
    expect(await screen.findByRole('menuitem', { name: 'Bảng điều khiển Quản trị' })).toBeTruthy()
    expect(screen.getByRole('menuitem', { name: 'Sổ địa chỉ' })).toBeTruthy()
    expect(screen.getByRole('menuitem', { name: 'Đơn hàng của tôi' })).toBeTruthy()
    expect(screen.getByRole('menuitem', { name: 'Đánh giá của tôi' })).toBeTruthy()
    expect(screen.getByRole('menuitem', { name: 'Khiếu nại của tôi' })).toBeTruthy()
    expect(screen.getByRole('menuitem', { name: 'Đăng ký bán hàng' })).toBeTruthy()
  })
})

describe('BuyerLayout role-based navigation', () => {
  it('hides cart, buyer order, and partner links for pure ADMINISTRATOR accounts', () => {
    renderBuyerLayout(['ADMINISTRATOR'])
    expect(screen.queryByRole('link', { name: 'Giỏ hàng' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Đơn hàng của tôi' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Đăng ký bán hàng' })).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Đối tác & Tài khoản' })).toBeNull()
  })

  it('hides cart, buyer order, and partner links for pure CS accounts', () => {
    renderBuyerLayout(['CS'])
    expect(screen.queryByRole('link', { name: 'Giỏ hàng' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Đơn hàng của tôi' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Đăng ký bán hàng' })).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Đối tác & Tài khoản' })).toBeNull()
  })

  it('shows cart and partner links for guests and BUYER accounts', () => {
    renderBuyerLayout(null)
    expect(screen.getAllByRole('link', { name: 'Giỏ hàng' }).length).toBe(2)
    expect(screen.getByRole('heading', { name: 'Đối tác & Tài khoản' })).toBeTruthy()

    cleanup()
    renderBuyerLayout(['BUYER'])
    expect(screen.getAllByRole('link', { name: 'Giỏ hàng' }).length).toBe(2)
    expect(screen.getByRole('link', { name: 'Đơn hàng của tôi' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Đối tác & Tài khoản' })).toBeTruthy()
  })
})
