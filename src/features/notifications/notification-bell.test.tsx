// @vitest-environment jsdom
import { cleanup, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { clearAuthSession } from '@/lib/auth/session'
import { QUICK_VIEW_COUNT, type InboxMessage } from './api'
import { NotificationBell } from './NotificationBell'
import { errorResponse, jsonResponse, renderWithProviders, requestOf, signIn } from './test-utils'

vi.mock('@/lib/env', () => ({
  env: { apiBaseUrl: 'http://api.test', demoMode: false },
}))

// Radix DropdownMenu cần vài API của trình duyệt mà jsdom không có.
beforeAll(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class ResizeObserverMock {
      observe = vi.fn()
      unobserve = vi.fn()
      disconnect = vi.fn()
    },
  )
  Element.prototype.scrollIntoView = vi.fn()
  Element.prototype.hasPointerCapture = vi.fn(() => false)
  Element.prototype.releasePointerCapture = vi.fn()
})
afterAll(() => vi.unstubAllGlobals())

afterEach(() => {
  cleanup()
  clearAuthSession()
  vi.restoreAllMocks()
})

function makeNotification(index: number, readAt: string | null = null): InboxMessage {
  return {
    notificationId: `ntf-${index}`,
    title: `Đơn hàng ord-${index} đã được giao`,
    message: `Gói hàng ${index} đã đến tay người nhận.`,
    actionUrl: `/account/orders/ord-${index}`,
    readAt,
    createdAt: '2026-11-20T02:05:00Z',
  }
}

const QUICK_ITEMS = [
  makeNotification(1),
  makeNotification(2),
  makeNotification(3, '2026-11-21T10:00:00Z'),
  makeNotification(4),
  makeNotification(5),
]

type Call = ReturnType<typeof requestOf>

type MockOptions = { unreadCount?: number; read?: () => Response; items?: InboxMessage[] }

function mockBackend(options: MockOptions = {}) {
  const calls: Call[] = []
  let unread = options.unreadCount ?? 3
  const items = options.items ?? QUICK_ITEMS
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const req = requestOf(input, init)
    calls.push(req)
    const { pathname, searchParams } = req.url
    if (pathname === '/v1/notifications' && req.method === 'GET') {
      const pageSize = Number(searchParams.get('pageSize'))
      return jsonResponse({
        data: items.slice(0, pageSize),
        pagination: { page: 1, pageSize, totalItems: items.length, totalPages: 1 },
        unreadCount: unread,
      })
    }
    if (pathname === '/v1/notifications/read-all') {
      unread = 0
      return jsonResponse({ markedAsRead: options.unreadCount ?? 3, unreadCount: 0 })
    }
    if (pathname.endsWith('/read')) {
      if (options.read) return options.read()
      unread = Math.max(0, unread - 1)
      return jsonResponse({ notificationId: pathname.split('/')[3], readAt: '2026-11-25T10:00:00Z', unreadCount: unread })
    }
    return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy.')
  })
  return calls
}

const posts = (calls: Call[]) => calls.filter((call) => call.method === 'POST')
const listGets = (calls: Call[]) => calls.filter((call) => call.url.pathname === '/v1/notifications')

async function openBell(user: ReturnType<typeof userEvent.setup>, name = 'Thông báo (3 chưa đọc)') {
  const bell = await screen.findByRole('button', { name })
  await user.click(bell)
  return bell
}

describe('NotificationBell (FR-NTF-002)', () => {
  it('shows the unread count on the badge and names the button after it', async () => {
    signIn()
    const calls = mockBackend({ unreadCount: 3 })
    renderWithProviders(<NotificationBell />)

    const bell = await screen.findByRole('button', { name: 'Thông báo (3 chưa đọc)' })
    expect(bell.textContent).toBe('3')
    // Chưa mở dropdown thì chưa gọi danh sách thông báo.
    expect(listGets(calls).map((call) => call.url.search)).toEqual(['?page=1&pageSize=1'])
  })

  it('renders a plain bell for guests and sends no request', async () => {
    const calls = mockBackend()
    renderWithProviders(<NotificationBell />)

    expect(screen.getByRole('button', { name: 'Thông báo' }).textContent).toBe('')
    expect(calls).toHaveLength(0)
  })

  it('lists the latest five in the quick view and marks one read right from the item', async () => {
    const user = userEvent.setup()
    signIn()
    const calls = mockBackend({ unreadCount: 3 })
    renderWithProviders(<NotificationBell />)

    await openBell(user)
    const first = await screen.findByRole('menuitem', { name: /Đơn hàng ord-1 đã được giao.*Chưa đọc$/ })
    expect(first.textContent).toContain('Gói hàng 1 đã đến tay người nhận.')
    expect(first.textContent).toContain('20/11 09:05')
    expect(screen.getAllByRole('menuitem', { name: /(Chưa đọc|Đã đọc)$/ })).toHaveLength(QUICK_VIEW_COUNT)
    expect(listGets(calls).some((call) => call.url.search === `?page=1&pageSize=${QUICK_VIEW_COUNT}`)).toBe(true)

    await user.click(first)
    expect(posts(calls).map((call) => call.url.pathname)).toEqual(['/v1/notifications/ntf-1/read'])
    // Badge giảm ngay theo số chưa đọc trong phản hồi, không chờ tải lại.
    await waitFor(() => expect(screen.getByRole('button', { name: 'Thông báo (2 chưa đọc)' })).toBeTruthy())
  })

  it('marks everything read at once', async () => {
    const user = userEvent.setup()
    signIn()
    const calls = mockBackend({ unreadCount: 3 })
    renderWithProviders(<NotificationBell />)

    await openBell(user)
    await user.click(await screen.findByRole('button', { name: 'Đánh dấu tất cả đã đọc' }))

    expect(posts(calls).map((call) => call.url.pathname)).toEqual(['/v1/notifications/read-all'])
    // Dropdown vẫn mở nên Radix đặt `aria-hidden` lên phần ngoài menu; nút chuông vẫn phải обнов nhật ngay.
    await waitFor(() => expect(screen.getByRole('button', { name: 'Thông báo', hidden: true })).toBeTruthy())
    expect(screen.queryByText('3')).toBeNull()
  })

  it('shows the backend error and keeps the badge when reading is refused with 403 (TC-NTF-02)', async () => {
    const user = userEvent.setup()
    signIn()
    mockBackend({
      unreadCount: 3,
      read: () => errorResponse(403, 'FORBIDDEN', 'Bạn không thể đọc thông báo của người khác.'),
    })
    renderWithProviders(<NotificationBell />)

    await openBell(user)
    await user.click(
      await screen.findByRole('menuitem', { name: 'Đánh dấu thông báo "Đơn hàng ord-1 đã được giao" là đã đọc' }),
    )

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('Bạn không thể đọc thông báo của người khác.')
    expect(screen.getByRole('button', { name: 'Thông báo (3 chưa đọc)', hidden: true })).toBeTruthy()
  })

  it('tells there is nothing to show instead of an empty panel', async () => {
    const user = userEvent.setup()
    signIn()
    mockBackend({ unreadCount: 0, items: [] })
    renderWithProviders(<NotificationBell />)

    await openBell(user, 'Thông báo')

    expect(await screen.findByText('Chưa có thông báo nào.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Xem tất cả thông báo' }).getAttribute('href')).toBe('/account/notifications')
  })
})
