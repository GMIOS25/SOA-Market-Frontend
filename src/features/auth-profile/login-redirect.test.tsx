// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { RouterProvider, createMemoryRouter, type RouteObject } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AdminIndexGate } from '@/app/guards'
import { routes } from '@/app/router'
import type { Role } from '@/lib/auth/roles'
import i18n from '@/lib/i18n'
import { LoginPage } from './pages/LoginPage'
import { clearAuthSession, getAuthSession } from './session'

vi.mock('@/lib/env', () => ({
  env: { apiBaseUrl: 'http://api.test', demoMode: false },
}))

afterEach(() => {
  cleanup()
  clearAuthSession()
  vi.restoreAllMocks()
})

function jsonResponse(body: unknown, init?: ResponseInit): Response {
  return new Response(JSON.stringify(body), {
    status: init?.status ?? 200,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  })
}

function mockLoginSuccess(roles: Role[]) {
  return vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
    jsonResponse({
      accessToken: 'jwt-access-test',
      refreshToken: 'jwt-refresh-test',
      expiresIn: 900,
      tokenType: 'Bearer',
      user: {
        userId: 'u-1',
        email: 'user@example.com',
        fullName: 'Nguyen Van Test',
        phone: '0901234567',
        status: 'ACTIVE',
        roles,
        createdAt: '2026-12-27T00:00:00Z',
      },
    }),
  )
}

function mockLoginError(
  status: number,
  body: { code: string; message: string },
  extraHeaders?: Record<string, string>,
) {
  return vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
    jsonResponse(body, { status, headers: extraHeaders }),
  )
}

function createTestRouter(initialEntries: string[]) {
  return createMemoryRouter(
    [
      { path: '/', element: <div>home-page</div> },
      { path: '/login', element: <LoginPage /> },
      { path: '/products', element: <div>products-page</div> },
      { path: '/products/:id', element: <div>product-detail-page</div> },
      { path: '/account/profile', element: <div>profile-page</div> },
      { path: '/cart', element: <div>cart-page</div> },
      { path: '/admin', element: <AdminIndexGate dashboard={<div>admin-dashboard-page</div>} /> },
      { path: '/admin/complaints/queue', element: <div>cs-complaints-queue-page</div> },
    ],
    { initialEntries },
  )
}

function renderRouter(router: ReturnType<typeof createMemoryRouter>) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <RouterProvider router={router} />
      </I18nextProvider>
    </QueryClientProvider>,
  )
}

async function submitLoginForm(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('Email'), 'user@example.com')
  await user.type(screen.getByLabelText('Mật khẩu'), 'StrongPass123')
  await user.click(screen.getByRole('button', { name: i18n.t('authProfile.login.submit') }))
}

function findProductAliasRoute(list: RouteObject[]): RouteObject | undefined {
  for (const route of list) {
    if (route.path === 'product') return route
    if (route.children) {
      const found = findProductAliasRoute(route.children)
      if (found) return found
    }
  }
  return undefined
}

describe('LoginPage post-login navigation (REQ-QOL-002)', () => {
  it('AC1: redirects BUYER without redirect query to /products and replaces /login in history', async () => {
    const user = userEvent.setup()
    mockLoginSuccess(['BUYER'])
    const router = createTestRouter(['/', '/login'])
    renderRouter(router)

    await submitLoginForm(user)

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/products')
    })
    expect(screen.getByText('products-page')).toBeTruthy()
    expect(screen.queryByText('profile-page')).toBeNull()
    expect(getAuthSession().accessToken).toBe('jwt-access-test')

    await router.navigate(-1)
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/')
    })
  })

  it('AC1: redirects BUYER+SELLER without redirect query to /products', async () => {
    const user = userEvent.setup()
    mockLoginSuccess(['BUYER', 'SELLER'])
    const router = createTestRouter(['/login'])
    renderRouter(router)

    await submitLoginForm(user)

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/products')
    })
    expect(screen.getByText('products-page')).toBeTruthy()
  })

  it('AC2 / A1: redirects to /cart when ?redirect=%2Fcart is provided', async () => {
    const user = userEvent.setup()
    mockLoginSuccess(['BUYER'])
    const router = createTestRouter(['/login?redirect=%2Fcart'])
    renderRouter(router)

    await submitLoginForm(user)

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/cart')
    })
    expect(screen.getByText('cart-page')).toBeTruthy()
  })

  it('A1: preserves path and query string in internal redirect target', async () => {
    const user = userEvent.setup()
    mockLoginSuccess(['BUYER'])
    const router = createTestRouter(['/login?redirect=%2Fproducts%2Fprd-1%3Fvariant%3Dv1'])
    renderRouter(router)

    await submitLoginForm(user)

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/products/prd-1')
      expect(router.state.location.search).toBe('?variant=v1')
    })
    expect(screen.getByText('product-detail-page')).toBeTruthy()
  })

  it('A2: redirects ADMINISTRATOR without redirect query to /admin', async () => {
    const user = userEvent.setup()
    mockLoginSuccess(['ADMINISTRATOR'])
    const router = createTestRouter(['/login'])
    renderRouter(router)

    await submitLoginForm(user)

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/admin')
    })
    expect(screen.getByText('admin-dashboard-page')).toBeTruthy()
  })

  it('A2: redirects CS without redirect query via /admin AdminIndexGate to /admin/complaints/queue', async () => {
    const user = userEvent.setup()
    mockLoginSuccess(['CS'])
    const router = createTestRouter(['/login'])
    renderRouter(router)

    await submitLoginForm(user)

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/admin/complaints/queue')
    })
    expect(screen.getByText('cs-complaints-queue-page')).toBeTruthy()
  })

  it.each([
    'https://example.com',
    '//evil.example',
    'javascript:alert(1)',
    '/\\evil.example',
  ])('AC3 / E1: ignores unsafe redirect %s and falls back to /products', async (unsafeRedirect) => {
    const user = userEvent.setup()
    mockLoginSuccess(['BUYER'])
    const router = createTestRouter([`/login?redirect=${encodeURIComponent(unsafeRedirect)}`])
    renderRouter(router)

    await submitLoginForm(user)

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/products')
    })
    expect(screen.getByText('products-page')).toBeTruthy()
  })

  it('AC4 / E2: keeps user on /login with error banner on 401 invalid credentials', async () => {
    const user = userEvent.setup()
    mockLoginError(401, {
      code: 'INVALID_CREDENTIALS',
      message: 'Email hoặc mật khẩu không chính xác',
    })
    const router = createTestRouter(['/login'])
    renderRouter(router)

    await submitLoginForm(user)

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('Email hoặc mật khẩu không chính xác')
    })
    expect(router.state.location.pathname).toBe('/login')
    expect(getAuthSession().accessToken).toBeNull()
  })

  it('E2: keeps user on /login with error banner on 403 locked account', async () => {
    const user = userEvent.setup()
    mockLoginError(403, {
      code: 'ACCOUNT_LOCKED',
      message: 'Tài khoản đã bị khóa.',
    })
    const router = createTestRouter(['/login'])
    renderRouter(router)

    await submitLoginForm(user)

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('Tài khoản đã bị khóa.')
    })
    expect(router.state.location.pathname).toBe('/login')
    expect(getAuthSession().accessToken).toBeNull()
  })

  it('E2: keeps user on /login with retry-after notice on 429 rate limit', async () => {
    const user = userEvent.setup()
    mockLoginError(
      429,
      {
        code: 'TOO_MANY_ATTEMPTS',
        message: 'Tạm khóa đăng nhập do nhập sai nhiều lần.',
      },
      { 'Retry-After': '900' },
    )
    const router = createTestRouter(['/login'])
    renderRouter(router)

    await submitLoginForm(user)

    await waitFor(() => {
      const alertText = screen.getByRole('alert').textContent ?? ''
      expect(alertText).toContain('Tạm khóa đăng nhập do nhập sai nhiều lần.')
      expect(alertText).toContain('900 giây')
    })
    expect(router.state.location.pathname).toBe('/login')
    expect(getAuthSession().accessToken).toBeNull()
  })

  it('A3: /product alias route redirects with replace to /products preserving search and hash', async () => {
    const productAliasRoute = findProductAliasRoute(routes)
    expect(productAliasRoute).toBeDefined()

    const router = createMemoryRouter(
      [
        { path: '/', element: <div>home-page</div> },
        productAliasRoute!,
        { path: '/products', element: <div>products-page</div> },
        { path: '*', element: <div>not-found-page</div> },
      ],
      { initialEntries: ['/', '/product?q=ao#list'] },
    )
    renderRouter(router)

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/products')
      expect(router.state.location.search).toBe('?q=ao')
      expect(router.state.location.hash).toBe('#list')
    })
    expect(screen.getByText('products-page')).toBeTruthy()
    expect(screen.queryByText('not-found-page')).toBeNull()

    await router.navigate(-1)
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/')
    })
  })
})
