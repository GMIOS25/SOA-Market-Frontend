// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router'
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

import { TooltipProvider } from '@/components/ui/tooltip'
import { clearAuthSession, setAuthSession } from '@/lib/auth/session'
import i18n from '@/lib/i18n'
import { AdminUsersPage } from '@/features/auth-profile/pages/AdminUsersPage'
import { ShippingLabelDialog } from '@/features/cart-checkout-order/components/ShippingLabelDialog'
import { ComplaintDossierColumn } from '@/features/complaints/components/ComplaintDossierColumn'
import { ReviewCard } from '@/features/reviews/components/ReviewCard'
import { AdminAuditLogsPage } from './AdminAuditLogsPage'
import { AdminOrdersPage } from './AdminOrdersPage'

const fetchMock = vi.fn<typeof fetch>()
const reqUrl = (input: RequestInfo | URL) =>
  typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url

function jsonRes(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function renderPage(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <I18nextProvider i18n={i18n}>
        <TooltipProvider>
          <MemoryRouter>{ui}</MemoryRouter>
        </TooltipProvider>
      </I18nextProvider>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  fetchMock.mockReset()
  setAuthSession({
    accessToken: 'jwt-adm',
    refreshToken: 'rt-adm',
    user: {
      userId: 'adm-1',
      email: 'admin@soa.vn',
      fullName: 'Admin',
      phone: '0900000000',
      status: 'ACTIVE',
      roles: ['ADMINISTRATOR'],
      createdAt: '2026-01-01T00:00:00Z',
    },
  })
})

afterEach(() => {
  cleanup()
  clearAuthSession()
  vi.unstubAllGlobals()
})

describe('Phase 1 — Admin Anonymized & Pending Deletion Display', () => {
  it('AdminUsersPage disables role/lock actions for ANONYMIZED users and lists status filters', async () => {
    fetchMock.mockImplementation(async () =>
      jsonRes({
        data: [
          {
            userId: 'u-anon',
            email: 'deleted_1234@anonymized.local',
            fullName: 'Người dùng đã xóa',
            phone: '',
            status: 'ANONYMIZED',
            roles: ['BUYER'],
            createdAt: '2026-01-01T00:00:00Z',
          },
        ],
        pagination: { page: 1, pageSize: 20, totalItems: 1, totalPages: 1 },
      }),
    )

    renderPage(<AdminUsersPage />)
    await screen.findAllByText('Người dùng đã xóa')
    expect(screen.getAllByRole('option', { name: 'Chờ xóa tài khoản' }).length).toBeGreaterThan(0)
    expect(screen.getAllByRole('option', { name: 'Đã ẩn danh hóa' }).length).toBeGreaterThan(0)
    for (const btn of screen.getAllByRole('button', { name: 'Phân quyền' })) {
      expect((btn as HTMLButtonElement).disabled).toBe(true)
    }
    for (const btn of screen.getAllByRole('button', { name: /Khóa/i })) {
      expect((btn as HTMLButtonElement).disabled).toBe(true)
    }
  })

  it('AdminOrdersPage and AdminAuditLogsPage fall back cleanly to Người dùng đã xóa', async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = reqUrl(input)
      if (url.includes('/v1/admin/orders')) {
        return jsonRes({
          data: [
            {
              orderId: '11111111-1111-1111-1111-111111111111',
              orderCode: 'ORD-ANON-01',
              buyerId: '22222222-2222-2222-2222-222222222222',
              buyerName: '',
              buyerEmail: '',
              status: 'COMPLETED',
              grandTotal: 150000,
              createdAt: '2026-01-01T00:00:00Z',
              sellerOrders: [],
            },
          ],
          pagination: { page: 1, pageSize: 20, totalItems: 1, totalPages: 1 },
          syncedAt: '2026-12-30T10:00:00Z',
        })
      }
      return jsonRes({
        data: [
          {
            auditId: '33333333-3333-3333-3333-333333333333',
            actor: '',
            role: 'BUYER',
            action: 'ACCOUNT_ANONYMIZED',
            entityType: 'User',
            entityId: '22222222-2222-2222-2222-222222222222',
            correlationId: '44444444-4444-4444-4444-444444444444',
            at: '2026-12-30T10:00:00Z',
          },
        ],
        pagination: { page: 1, pageSize: 20, totalItems: 1, totalPages: 1 },
        syncedAt: '2026-12-30T10:00:00Z',
      })
    })

    renderPage(<AdminOrdersPage />)
    expect((await screen.findAllByText('Người dùng đã xóa')).length).toBeGreaterThan(0)
    cleanup()

    renderPage(<AdminAuditLogsPage />)
    expect((await screen.findAllByText('Người dùng đã xóa')).length).toBeGreaterThan(0)
  })

  it('renders anonymized buyerDisplayName on ReviewCard, ComplaintDossierColumn, and null-safe ShippingLabelDialog', () => {
    renderPage(
      <>
        <ReviewCard
          stars={5}
          content="Rất tốt"
          createdAt="2026-12-30T10:00:00Z"
          buyerDisplayName="Người dùng đã xóa"
        />
        <ComplaintDossierColumn
          complaint={{
            complaintId: 'c-1',
            complaintCode: 'CPL-001',
            sellerOrderId: 'so-1',
            orderId: 'o-1',
            buyerId: 'b-1',
            buyerDisplayName: 'Người dùng đã xóa',
            shopId: 's-1',
            type: 'DAMAGED',
            requestedResolution: 'FULL_REFUND',
            description: 'Hư hỏng khi vận chuyển',
            status: 'ESCALATED',
            priority: 1,
            unverifiedFlag: false,
            returnReceivedConfirmed: false,
            version: 1,
            createdAt: '2026-12-30T10:00:00Z',
            updatedAt: '2026-12-30T10:00:00Z',
          }}
          relatedComplaints={[]}
          isRefetching={false}
          onRetryDossier={() => {}}
        />
        <ShippingLabelDialog
          open={true}
          onOpenChange={() => {}}
          label={null}
          sellerOrderCode="SO-ANON-1"
          deliveryAddress={null}
        />
      </>,
    )

    expect(screen.getAllByText('Người dùng đã xóa').length).toBeGreaterThanOrEqual(3)
  })
})
