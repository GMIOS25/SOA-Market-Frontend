// @vitest-environment jsdom
import { QueryClient } from '@tanstack/react-query'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { clearAuthSession } from '@/lib/auth/session'
import { formatDateTime } from '@/lib/format'
import {
  apiListNotifications,
  apiReadAllNotifications,
  apiReadNotification,
  NOTIFICATIONS_PAGE_SIZE,
  notificationKeys,
  type Inbox,
  type InboxMessage,
} from './api'
import { actionHref } from './helpers'
import { applyReadAllReceipt, applyReadReceipt } from './inbox-cache'
import { NotificationsPage } from './NotificationsPage'
import { errorResponse, jsonResponse, LocationProbe, renderAt, requestOf, signIn } from './test-utils'

vi.mock('@/lib/env', () => ({
  env: { apiBaseUrl: 'http://api.test', demoMode: false },
}))

afterEach(() => {
  cleanup()
  clearAuthSession()
  vi.restoreAllMocks()
})

const READ_AT = '2026-11-25T10:00:00Z'

function makeNotification(overrides: Partial<InboxMessage> = {}): InboxMessage {
  return {
    notificationId: 'ntf-1',
    title: 'Đơn hàng ord-1 đã được giao',
    message: 'Gói hàng của Shop A đã đến tay người nhận.',
    actionUrl: '/account/orders/ord-1',
    readAt: null,
    createdAt: '2026-11-20T02:05:00Z',
    ...overrides,
  }
}

function makeInbox(data: InboxMessage[], overrides: Partial<Inbox> = {}): Inbox {
  return {
    data,
    pagination: { page: 1, pageSize: NOTIFICATIONS_PAGE_SIZE, totalItems: data.length, totalPages: 1 },
    unreadCount: data.filter((item) => !item.readAt).length,
    ...overrides,
  }
}

const FIRST = makeNotification()
const SECOND = makeNotification({
  notificationId: 'ntf-2',
  title: 'Khiếu nại cpl-9 đã được tiếp nhận',
  message: 'Chúng tôi đang xử lý khiếu nại của bạn.',
  actionUrl: '/account/complaints/cpl-9',
  createdAt: '2026-11-19T08:00:00Z',
})
const READ_ONE = makeNotification({
  notificationId: 'ntf-3',
  title: 'Đơn hàng ord-0 đang được giao',
  message: 'Shipper đang trên đường đến bạn.',
  actionUrl: '/account/orders/ord-0',
  readAt: '2026-11-18T09:30:00Z',
  createdAt: '2026-11-18T09:00:00Z',
})

type Call = ReturnType<typeof requestOf>

type MockOptions = { inbox?: Inbox; read?: () => Response }

/** Backend có trạng thái như thật: đọc một dòng thì các lần GET sau thấy dòng đó đã đọc. */
function mockBackend(options: MockOptions = {}) {
  const calls: Call[] = []
  let current = options.inbox ?? makeInbox([FIRST, SECOND, READ_ONE])
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const req = requestOf(input, init)
    calls.push(req)
    const { pathname } = req.url
    if (pathname === '/v1/notifications' && req.method === 'GET') return jsonResponse(current)
    if (pathname === '/v1/notifications/read-all') {
      current = { ...current, data: (current.data ?? []).map((item) => ({ ...item, readAt: READ_AT })), unreadCount: 0 }
      return jsonResponse({ markedAsRead: current.data?.length ?? 0, unreadCount: 0 })
    }
    if (pathname.startsWith('/v1/notifications/') && pathname.endsWith('/read')) {
      if (options.read) return options.read()
      const id = pathname.split('/')[3] ?? ''
      current = {
        ...current,
        data: (current.data ?? []).map((item) => (item.notificationId === id && !item.readAt ? { ...item, readAt: READ_AT } : item)),
        unreadCount: Math.max(0, current.unreadCount - 1),
      }
      return jsonResponse({ notificationId: id, readAt: READ_AT, unreadCount: current.unreadCount })
    }
    return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy.')
  })
  return calls
}

const posts = (calls: Call[]) => calls.filter((call) => call.method === 'POST')
const listGets = (calls: Call[]) => calls.filter((call) => call.url.pathname === '/v1/notifications')
const markButton = (item: InboxMessage) => screen.getByRole('button', { name: `Đánh dấu thông báo "${item.title}" là đã đọc` })

const route = (
  <>
    <Route
      path="/account/notifications"
      element={
        <>
          <NotificationsPage />
          <LocationProbe />
        </>
      }
    />
    <Route path="/account/orders/:id" element={<LocationProbe />} />
    <Route path="/account/complaints/:id" element={<LocationProbe />} />
  </>
)

describe('notifications API (SVC-NTF)', () => {
  it('lists the inbox with paging and the unread filter, then reads one or all notifications', async () => {
    const calls = mockBackend()
    const inbox = await apiListNotifications({ page: 2, pageSize: 20, unreadOnly: true })
    expect(inbox.unreadCount).toBe(2)
    expect(calls[0]?.method).toBe('GET')
    expect(calls[0]?.url.pathname).toBe('/v1/notifications')
    expect(calls[0]?.url.search).toBe('?page=2&pageSize=20&unreadOnly=true')

    const receipt = await apiReadNotification('ntf-1')
    expect(receipt.unreadCount).toBe(1)
    expect(calls[1]?.method).toBe('POST')
    expect(calls[1]?.url.pathname).toBe('/v1/notifications/ntf-1/read')

    await apiReadAllNotifications()
    expect(calls[2]?.url.pathname).toBe('/v1/notifications/read-all')
  })

  it("turns the 403 of someone else's notification into an ApiError (TC-NTF-02)", async () => {
    mockBackend({ read: () => errorResponse(403, 'FORBIDDEN', 'Bạn không thể đọc thông báo của người khác.') })
    await expect(apiReadNotification('ntf-x')).rejects.toMatchObject({ status: 403, code: 'FORBIDDEN' })
  })
})

describe('actionHref', () => {
  it('keeps in-app paths and http(s) URLs and drops everything else', () => {
    expect(actionHref('/account/orders/ord-1')).toEqual({ kind: 'internal', to: '/account/orders/ord-1' })
    expect(actionHref('https://soa.vn/account/orders/ord-1')).toEqual({
      kind: 'external',
      href: 'https://soa.vn/account/orders/ord-1',
    })
    expect(actionHref(null)).toBeNull()
    expect(actionHref('javascript:alert(1)')).toBeNull()
    expect(actionHref('//evil.example/orders')).toBeNull()
    expect(actionHref('orders/1')).toBeNull()
  })
})

describe('inbox cache', () => {
  it('applyReadReceipt updates the unread count at once and removes the item from unread-only pages', () => {
    const queryClient = new QueryClient()
    const all = notificationKeys.list({ page: 1, pageSize: 20 })
    const unread = notificationKeys.list({ page: 1, pageSize: 20, unreadOnly: true })
    queryClient.setQueryData(notificationKeys.unreadCount, 2)
    queryClient.setQueryData(all, makeInbox([FIRST, SECOND, READ_ONE]))
    queryClient.setQueryData(unread, makeInbox([FIRST, SECOND]))

    applyReadReceipt(queryClient, { notificationId: FIRST.notificationId, readAt: READ_AT, unreadCount: 1 })

    expect(queryClient.getQueryData(notificationKeys.unreadCount)).toBe(1)
    const allAfter = queryClient.getQueryData<Inbox>(all)
    expect(allAfter?.data?.map((item) => item.notificationId)).toEqual(['ntf-1', 'ntf-2', 'ntf-3'])
    expect(allAfter?.data?.[0]?.readAt).toBe(READ_AT)
    expect(allAfter?.unreadCount).toBe(1)
    expect(queryClient.getQueryData<Inbox>(unread)?.data?.map((item) => item.notificationId)).toEqual(['ntf-2'])
  })

  it('applyReadAllReceipt zeroes the unread count and marks every cached page read', () => {
    const queryClient = new QueryClient()
    const all = notificationKeys.list({ page: 1, pageSize: 20 })
    const unread = notificationKeys.list({ page: 1, pageSize: 20, unreadOnly: true })
    queryClient.setQueryData(notificationKeys.unreadCount, 2)
    queryClient.setQueryData(all, makeInbox([FIRST, SECOND, READ_ONE]))
    queryClient.setQueryData(unread, makeInbox([FIRST, SECOND]))

    applyReadAllReceipt(queryClient, { markedAsRead: 2, unreadCount: 0 })

    expect(queryClient.getQueryData(notificationKeys.unreadCount)).toBe(0)
    const after = queryClient.getQueryData<Inbox>(all)
    expect(after?.data?.every((item) => item.readAt !== null)).toBe(true)
    expect(after?.unreadCount).toBe(0)
    expect(queryClient.getQueryData<Inbox>(unread)?.data).toEqual([])
  })
})

describe('NotificationsPage (FR-NTF-002)', () => {
  it('lists the inbox newest first, marks unread items and links each one to its page', async () => {
    signIn()
    const calls = mockBackend()
    renderAt('/account/notifications', route)

    expect(await screen.findByRole('heading', { level: 1, name: 'Thông báo' })).toBeTruthy()
    await screen.findByText(FIRST.title)
    const titles = screen.getAllByRole('listitem').map((item) => item.textContent ?? '')
    expect(titles[0]).toContain(FIRST.title)
    expect(titles[1]).toContain(SECOND.title)
    expect(titles[2]).toContain(READ_ONE.title)
    expect(screen.getByText(formatDateTime(FIRST.createdAt))).toBeTruthy()
    expect(screen.getByText('2 chưa đọc')).toBeTruthy()
    expect(within(screen.getByRole('list')).getAllByText('Chưa đọc')).toHaveLength(2)
    expect(within(screen.getByRole('list')).getByText('Đã đọc')).toBeTruthy()
    const links = screen.getAllByRole('link', { name: 'Xem chi tiết' })
    expect(links).toHaveLength(3)
    expect(links[0]?.getAttribute('href')).toBe('/account/orders/ord-1')
    expect(listGets(calls).some((call) => call.url.search === `?page=1&pageSize=${NOTIFICATIONS_PAGE_SIZE}`)).toBe(true)
  })

  it('filters unread items and paginates through the URL', async () => {
    const user = userEvent.setup()
    signIn()
    const calls = mockBackend({
      inbox: makeInbox([FIRST, SECOND], {
        pagination: { page: 1, pageSize: NOTIFICATIONS_PAGE_SIZE, totalItems: 25, totalPages: 2 },
        unreadCount: 25,
      }),
    })
    renderAt('/account/notifications', route)
    await screen.findByText(FIRST.title)

    await user.click(screen.getByRole('button', { name: 'Chưa đọc' }))
    await waitFor(() =>
      expect(listGets(calls).some((call) => call.url.search === `?page=1&pageSize=${NOTIFICATIONS_PAGE_SIZE}&unreadOnly=true`)).toBe(true),
    )
    expect(screen.getByTestId('location').textContent).toBe('/account/notifications?filter=unread')

    await user.click(screen.getByRole('button', { name: 'Trang sau' }))
    await waitFor(() =>
      expect(listGets(calls).some((call) => call.url.search === `?page=2&pageSize=${NOTIFICATIONS_PAGE_SIZE}&unreadOnly=true`)).toBe(true),
    )
    expect(screen.getByTestId('location').textContent).toBe('/account/notifications?filter=unread&page=2')
    expect(screen.getByText('Trang 2 / 2')).toBeTruthy()
  })

  it('marks one notification read and drops the unread count immediately (AC2)', async () => {
    const user = userEvent.setup()
    signIn()
    const calls = mockBackend()
    renderAt('/account/notifications', route)
    await screen.findByText(FIRST.title)

    await user.click(markButton(FIRST))

    expect(await screen.findByText('1 chưa đọc')).toBeTruthy()
    expect(posts(calls).map((call) => call.url.pathname)).toEqual(['/v1/notifications/ntf-1/read'])
    await waitFor(() => expect(screen.queryByRole('button', { name: `Đánh dấu thông báo "${FIRST.title}" là đã đọc` })).toBeNull())
    expect(within(screen.getByRole('list')).getAllByText('Chưa đọc')).toHaveLength(1)
    expect(within(screen.getByRole('list')).getAllByText('Đã đọc')).toHaveLength(2)
  })

  it('marks everything read at once', async () => {
    const user = userEvent.setup()
    signIn()
    const calls = mockBackend()
    renderAt('/account/notifications', route)
    await screen.findByText(FIRST.title)

    await user.click(screen.getByRole('button', { name: 'Đánh dấu tất cả đã đọc' }))

    expect(await screen.findByText('0 chưa đọc')).toBeTruthy()
    expect(posts(calls).map((call) => call.url.pathname)).toEqual(['/v1/notifications/read-all'])
    await waitFor(() => expect(within(screen.getByRole('list')).queryByText('Chưa đọc')).toBeNull())
    expect(screen.getByRole('button', { name: 'Đánh dấu tất cả đã đọc' }).hasAttribute('disabled')).toBe(true)
  })

  it('keeps the item unread and shows the backend message when reading is refused with 403 (TC-NTF-02)', async () => {
    const user = userEvent.setup()
    signIn()
    mockBackend({ read: () => errorResponse(403, 'FORBIDDEN', 'Bạn không thể đọc thông báo của người khác.') })
    renderAt('/account/notifications', route)
    await screen.findByText(FIRST.title)

    await user.click(markButton(FIRST))

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('Bạn không thể đọc thông báo của người khác.')
    expect(screen.getByText('2 chưa đọc')).toBeTruthy()
    expect(markButton(FIRST)).toBeTruthy()
  })

  it('opens the page a notification points to and marks it read on the way', async () => {
    const user = userEvent.setup()
    signIn()
    const calls = mockBackend()
    renderAt('/account/notifications', route)
    await screen.findByText(FIRST.title)

    await user.click(screen.getAllByRole('link', { name: 'Xem chi tiết' })[0]!)

    expect(await screen.findByText('/account/orders/ord-1')).toBeTruthy()
    expect(posts(calls).map((call) => call.url.pathname)).toEqual(['/v1/notifications/ntf-1/read'])
  })

  it('shows the empty state when there is nothing to show', async () => {
    signIn()
    mockBackend({ inbox: makeInbox([]) })
    renderAt('/account/notifications', route)

    expect(await screen.findByText('Chưa có thông báo nào')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Đánh dấu tất cả đã đọc' }).hasAttribute('disabled')).toBe(true)
  })

  it('falls back with a retry instead of a blank page when the service is down (NFR-REL-005)', async () => {
    signIn()
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => errorResponse(503, 'SERVICE_UNAVAILABLE', 'Vui lòng thử lại sau'))
    renderAt('/account/notifications', route)

    expect(await screen.findByText('Tạm thời chưa tải được thông báo. Vui lòng thử lại.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Thử tải lại khối này' })).toBeTruthy()
  })
})
