// File tiện ích chỉ dùng cho test (không thuộc bản build): được phép xuất cả hàm lẫn component.
/* eslint-disable react-refresh/only-export-components */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter, Routes, useLocation } from 'react-router'
import { TooltipProvider } from '@/components/ui/tooltip'
import type { Role } from '@/lib/auth/roles'
import { setAuthSession } from '@/lib/auth/session'
import '@/lib/dayjs'
import '@/lib/i18n'

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

/** Lỗi theo Huma Error Model của backend, kèm correlationId. */
export function errorResponse(status: number, code: string, message: string): Response {
  return jsonResponse({ code, message, details: null, correlationId: 'corr-test-1' }, status)
}

export type SentRequest = {
  url: URL
  method: string
  headers: Headers
  /** Promise của body (chuỗi rỗng với GET). */
  bodyText: Promise<string>
}

/** Đọc request mà openapi-fetch / authFetch gửi đi (Request object hoặc URL + init). */
export function requestOf(input: RequestInfo | URL, init?: RequestInit): SentRequest {
  if (input instanceof Request) {
    return {
      url: new URL(input.url),
      method: input.method.toUpperCase(),
      headers: new Headers(input.headers),
      bodyText: input.clone().text(),
    }
  }
  return {
    url: new URL(String(input), 'http://localhost'),
    method: (init?.method ?? 'GET').toUpperCase(),
    headers: new Headers(init?.headers),
    bodyText: Promise.resolve(typeof init?.body === 'string' ? init.body : ''),
  }
}

/** Phiên đăng nhập đã xác thực; mặc định là một người mua. */
export function signIn(roles: Role[] = ['BUYER']) {
  setAuthSession({
    accessToken: 'access-test',
    refreshToken: 'r',
    user: { userId: 'u-test', email: 'test@soa.vn', fullName: 'Test', phone: '', createdAt: '', status: 'ACTIVE', roles },
  })
}

/** Hiện URL hiện tại để test assert điều hướng. */
export function LocationProbe() {
  const location = useLocation()
  return <output data-testid="location">{`${location.pathname}${location.search}`}</output>
}

function testQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
}

/** Render một component đơn lẻ (không route) trong các provider của app. */
export function renderWithProviders(element: ReactElement) {
  return render(
    <QueryClientProvider client={testQueryClient()}>
      <TooltipProvider>
        <MemoryRouter initialEntries={['/']}>{element}</MemoryRouter>
      </TooltipProvider>
    </QueryClientProvider>,
  )
}

/** Render một trang theo URL, với `<Routes>`/`<Route>` do test khai báo. */
export function renderAt(path: string, routeTree: ReactElement) {
  const queryClient = testQueryClient()
  const view = render(
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>{routeTree}</Routes>
        </MemoryRouter>
      </TooltipProvider>
    </QueryClientProvider>,
  )
  return { ...view, queryClient }
}
