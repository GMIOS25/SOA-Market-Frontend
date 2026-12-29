// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/env', () => ({
  env: { apiBaseUrl: 'http://api.test', demoMode: false, mediaBaseUrl: 'http://media.test/public-products' },
}))

import '@/lib/i18n'
import { clearAuthSession, setAuthSession } from '@/lib/auth/session'
import { AdminUsersPage } from './pages/AdminUsersPage'

const ADMIN_ID = '00000000-0000-4000-8000-000000000000'

type User = {
  userId: string
  email: string
  fullName: string
  phone: string
  createdAt: string
  status: string
  roles: string[]
}

const VERIFIED: User = {
  userId: '11111111-1111-4111-8111-111111111111',
  email: 'seller1@soa-market.local',
  fullName: 'Nguyễn Văn A',
  phone: '0900000001',
  createdAt: '2026-11-01T00:00:00Z',
  status: 'ACTIVE',
  roles: ['BUYER', 'SELLER'],
}

const UNVERIFIED: User = {
  userId: '22222222-2222-4222-8222-222222222222',
  email: 'moi@soa-market.local',
  fullName: 'Trần Thị B',
  phone: '0900000002',
  createdAt: '2026-11-02T00:00:00Z',
  status: 'PENDING_VERIFICATION',
  roles: [],
}

let users: User[]

beforeEach(() => {
  users = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => {
      const body = { data: users, pagination: { page: 1, pageSize: 20, totalItems: users.length, totalPages: 1 } }
      return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }),
  )
  setAuthSession({
    accessToken: 'access-admin',
    refreshToken: 'refresh-1',
    user: { userId: ADMIN_ID, email: 'admin@soa-market.local', fullName: 'Admin', phone: '0900000000', createdAt: '', status: 'ACTIVE', roles: ['ADMINISTRATOR'] },
  })
})

afterEach(() => {
  cleanup()
  clearAuthSession()
  vi.unstubAllGlobals()
})

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/admin/users']}>
        <AdminUsersPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const ROLE_CODE = /\b(BUYER|SELLER|CS|ADMINISTRATOR)\b/

describe('AdminUsersPage (/admin/users)', () => {
  it('BUG-020: names roles in Vietnamese and fills the empty role cell for unverified accounts', async () => {
    users = [VERIFIED, UNVERIFIED]
    renderPage()

    const rows = within(await screen.findByRole('table')).getAllByRole('row')
    expect(rows[1]!.textContent).toContain('Người mua')
    expect(rows[1]!.textContent).toContain('Nhà bán')
    expect(rows[2]!.textContent).toContain('Chưa xác minh')
    expect(screen.getByRole('combobox', { name: 'Lọc theo vai trò' }).textContent).not.toMatch(ROLE_CODE)
  })

  it('BUG-020: keeps "Phân quyền" on one line and lists roles in Vietnamese in the roles dialog', async () => {
    users = [VERIFIED]
    renderPage()
    const u = userEvent.setup()

    const buttons = within(await screen.findByRole('table')).getAllByRole('button', { name: 'Phân quyền' })
    for (const button of buttons) expect(button.className).toContain('whitespace-nowrap')

    await u.click(buttons[0]!)
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByRole('checkbox', { name: 'Quản trị viên' })).toBeTruthy()
    expect(dialog.textContent).not.toMatch(ROLE_CODE)
  })

  it('BUG-020: explains locking in plain Vietnamese without internal tokens', async () => {
    users = [VERIFIED]
    renderPage()
    const u = userEvent.setup()

    await u.click(await screen.findByRole('button', { name: 'Khóa' }))

    const dialog = await screen.findByRole('dialog')
    expect(dialog.textContent).toContain('đăng xuất khỏi mọi thiết bị')
    expect(dialog.textContent).not.toMatch(/Access token|NATS|KV/)
  })
})
