// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, configure, render, waitFor } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import '@/lib/i18n'
import type { Role } from '@/lib/auth/roles'
import { clearAuthSession, setAuthSession } from '@/lib/auth/session'
import { routes } from './router'

// Các trang lazy phải tải module trước khi guard kịp render; máy chậm khi chạy song song cần nhiều thời gian hơn.
configure({ asyncUtilTimeout: 5000 })

/** Mở `path` bằng router thật (client) và trả về router để đọc vị trí sau các lần chuyển hướng. `roles` rỗng = khách. */
function open(path: string, roles: Role[]) {
  if (roles.length) {
    setAuthSession({
      accessToken: 'access-test',
      refreshToken: 'r',
      user: { userId: 'u-test', email: 'test@soa.vn', fullName: 'Test', phone: '', createdAt: '', status: 'ACTIVE', roles },
    })
  } else {
    clearAuthSession()
  }
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return router
}

beforeAll(() => vi.spyOn(window, 'scrollTo').mockImplementation(() => {}))

afterEach(() => {
  cleanup()
  clearAuthSession()
})

describe('route aliases', () => {
  it('/admin/complaints redirects to the complaint queue instead of 404 for CS and administrator (BUG-009)', async () => {
    for (const roles of [['CS'], ['ADMINISTRATOR']] as const) {
      cleanup()
      const router = open('/admin/complaints', [...roles])
      await waitFor(() => expect(router.state.location.pathname).toBe('/admin/complaints/queue'))
      expect(router.state.location.search).toBe('')
    }
  })

  it('/admin/complaints keeps the guard: guest is sent to login, buyer gets 403', async () => {
    const guest = open('/admin/complaints', [])
    await waitFor(() => expect(guest.state.location.pathname).toBe('/login'))
    expect(guest.state.location.search).toBe('?redirect=%2Fadmin%2Fcomplaints')
    cleanup()

    open('/admin/complaints', ['BUYER'])
    await waitFor(() => expect(document.body.textContent).toContain('Không có quyền truy cập'))
  })
})

describe('route guards and page semantics (BUG-022)', () => {
  const mainElements = () => Array.from(document.querySelectorAll('main'))

  it('renders exactly one <main> for 403/404 pages shown inside a layout and for a bare 403', async () => {
    open('/admin/users', ['CS'])
    await waitFor(() => expect(document.body.textContent).toContain('Không có quyền truy cập'))
    expect(mainElements()).toHaveLength(1)
    expect(document.querySelectorAll('#main')).toHaveLength(1)
    cleanup()

    open('/trang-khong-ton-tai', [])
    await waitFor(() => expect(document.body.textContent).toContain('Không tìm thấy trang'))
    expect(mainElements()).toHaveLength(1)
    cleanup()

    // `/seller` bị chặn trước khi layout kịp render, nên trang 403 đứng một mình phải tự có `<main>`.
    open('/seller', ['BUYER'])
    await waitFor(() => expect(document.body.textContent).toContain('Không có quyền truy cập'))
    expect(mainElements()).toHaveLength(1)
  })

  it('never shows an empty <main> while a guard redirects a guest to login', async () => {
    const router = open('/seller-onboarding', [])
    let emptyMainFrames = 0
    const check = () => {
      if (mainElements().some((main) => main.childElementCount === 0)) emptyMainFrames += 1
    }
    const observer = new MutationObserver(check)
    observer.observe(document.body, { childList: true, subtree: true })

    await waitFor(() => expect(router.state.location.pathname).toBe('/login'))
    await waitFor(() => expect(document.querySelector('main')?.textContent).toContain('Đăng nhập'))

    observer.disconnect()
    check()
    expect(emptyMainFrames).toBe(0)
    expect(document.querySelectorAll('main header')).toHaveLength(0)
  })
})
