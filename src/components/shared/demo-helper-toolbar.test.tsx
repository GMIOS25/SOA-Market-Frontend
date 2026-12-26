// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import '@/lib/i18n'
import { clearAuthSession, setAuthSession } from '@/lib/auth/session'
import { DemoHelperToolbar } from './demo-helper-toolbar'

function mountToolbar() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <DemoHelperToolbar />
    </QueryClientProvider>,
  )
}

afterEach(() => {
  cleanup()
  clearAuthSession()
})

describe('DemoHelperToolbar (T2-14)', () => {
  it('opens quick links for Mailpit, Consul, Grafana, Traefik, MinIO and hides Mock button when logged out', () => {
    mountToolbar()

    fireEvent.click(screen.getByRole('button', { name: 'Công cụ Demo SOA' }))

    expect(screen.getByRole('link', { name: /Mailpit/i }).getAttribute('href')).toBe('http://localhost:8025')
    expect(screen.getByRole('link', { name: /Consul/i }).getAttribute('href')).toBe('http://localhost:8500')
    expect(screen.getByRole('link', { name: /Grafana/i }).getAttribute('href')).toBe('http://localhost:3000')
    expect(screen.getByRole('link', { name: /Traefik/i }).getAttribute('href')).toBe('http://localhost:8088')
    expect(screen.getByRole('link', { name: /MinIO/i }).getAttribute('href')).toBe('http://localhost:9001')
    expect(screen.queryByRole('button', { name: 'Điều khiển mô phỏng' })).toBeNull()
  })

  it('shows MockControlPanel trigger when authenticated', () => {
    setAuthSession({
      accessToken: 'access-demo',
      refreshToken: 'refresh-demo',
      user: {
        userId: '01a20e22-4887-7e44-95a8-f2e30decc0c6',
        email: 'buyer@soa-market.local',
        fullName: 'Buyer Demo',
        phone: '0901234567',
        roles: ['BUYER'],
        status: 'ACTIVE',
        createdAt: '2026-11-24T00:00:00Z',
      },
    })
    mountToolbar()

    fireEvent.click(screen.getByRole('button', { name: 'Công cụ Demo SOA' }))
    expect(screen.getByRole('button', { name: 'Điều khiển mô phỏng' })).toBeTruthy()
  })
})
