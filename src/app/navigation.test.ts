import { isValidElement } from 'react'
import { matchRoutes, type RouteObject } from 'react-router'
import { describe, expect, it } from 'vitest'
import { isFeatureEnabled } from '@/lib/env'
import { ADMIN_NAV, SELLER_NAV, findActiveNav, navForRoles } from './navigation'
import { postLoginPathFor, resolveInternalRedirect, safeRedirect } from './redirects'
import { routes } from './router'
import { AdminIndexGate, RequireRole } from './guards'

const allNavItems = [...SELLER_NAV, ...ADMIN_NAV].flatMap((group) => group.items)
const activeItems = allNavItems.filter((item) => isFeatureEnabled(item.featureFlag))
const disabledItems = allNavItems.filter((item) => !isFeatureEnabled(item.featureFlag))

/** Vai trò của RequireRole sâu nhất bao quanh route khớp `path`. */
function guardRolesFor(path: string): readonly string[] | undefined {
  const matches = matchRoutes(routes, path) ?? []
  let roles: readonly string[] | undefined
  for (const { route } of matches as { route: RouteObject }[]) {
    let element = route.element
    // AdminIndexGate bọc RequireRole của Dashboard trong prop `dashboard`.
    if (isValidElement<{ dashboard?: unknown }>(element) && element.type === AdminIndexGate) {
      element = element.props.dashboard as typeof element
    }
    if (isValidElement<{ roles: readonly string[] }>(element) && element.type === RequireRole) {
      roles = element.props.roles
    }
  }
  return roles
}

describe('navigation ↔ router', () => {
  it.each(activeItems.map((item) => [item.to, item] as const))('%s is a registered route guarded by its menu roles', (to, item) => {
    const matches = matchRoutes(routes, to) ?? []
    expect(matches.at(-1)?.route.path).not.toBe('*')
    expect(guardRolesFor(to)).toEqual(item.roles)
  })

  if (disabledItems.length > 0) {
    it.each(disabledItems.map((item) => [item.to] as const))('%s is hidden behind a disabled v2 feature flag', (to) => {
      const matches = matchRoutes(routes, to) ?? []
      expect(matches.at(-1)?.route.path).toBe('*')
    })
  }

  it('maps /product alias to the product redirect route instead of 404 (REQ-QOL-002 A3)', () => {
    expect(matchRoutes(routes, '/product')?.at(-1)?.route.path).toBe('product')
  })

  it('unknown paths fall through to 404', () => {
    expect(matchRoutes(routes, '/khong-ton-tai')?.at(-1)?.route.path).toBe('*')
  })
})

describe('navForRoles', () => {
  it('CS only sees Operations (orders, transactions, exceptions) and Support', () => {
    const groups = navForRoles(ADMIN_NAV, ['CS'])
    expect(groups.map((g) => g.id)).toEqual(['operations', 'support'])
    expect(groups.flatMap((g) => g.items.map((i) => i.id))).toEqual([
      'adminOrders',
      'adminTransactions',
      'adminExceptions',
      'adminComplaintsQueue',
    ])
  })

  it('admin menu stays within 2 levels and 4 groups (NFR-USA-006)', () => {
    expect(navForRoles(ADMIN_NAV, ['ADMINISTRATOR'])).toHaveLength(4)
  })
})

describe('findActiveNav', () => {
  it('matches detail pages to their section and the index only exactly', () => {
    expect(findActiveNav(SELLER_NAV, '/seller/orders/abc')?.item.id).toBe('sellerOrders')
    expect(findActiveNav(SELLER_NAV, '/seller')?.item.id).toBe('sellerDashboard')
    expect(findActiveNav(ADMIN_NAV, '/admin/complaints/queue')?.item.id).toBe('adminComplaintsQueue')
  })
})

describe('safeRedirect', () => {
  it.each([
    ['/account/orders?page=2', '/account/orders?page=2'],
    [null, '/'],
    ['https://evil.example', '/'],
    ['//evil.example', '/'],
    ['/\\evil.example', '/'],
    ['javascript:alert(1)', '/'],
    ['/\t/evil.example', '/'],
    ['products', '/'],
    ['/login', '/'],
    ['/login/', '/'],
    ['/login///', '/'],
    ['/login/?redirect=/cart', '/'],
    ['/LOGIN/', '/'],
  ])('%s → %s', (input, expected) => {
    expect(safeRedirect(input)).toBe(expected)
  })

  it('supports a custom fallback and exposes resolveInternalRedirect', () => {
    expect(safeRedirect('https://evil.example', '/products')).toBe('/products')
    expect(resolveInternalRedirect('/cart')).toBe('/cart')
    expect(resolveInternalRedirect('/login?redirect=/cart')).toBeNull()
    expect(resolveInternalRedirect('/login/')).toBeNull()
    expect(resolveInternalRedirect('/login///')).toBeNull()
    expect(resolveInternalRedirect('/login/?redirect=/cart')).toBeNull()
    expect(resolveInternalRedirect('/LOGIN/')).toBeNull()
  })
})

describe('postLoginPathFor (REQ-QOL-002)', () => {
  it.each([
    [{ roles: ['BUYER'] }, null, '/products'],
    [{ roles: ['BUYER', 'SELLER'] }, null, '/products'],
    [{ roles: ['SELLER'] }, null, '/products'],
    [{ roles: ['ADMINISTRATOR'] }, null, '/admin'],
    [{ roles: ['BUYER', 'ADMINISTRATOR'] }, null, '/admin'],
    [{ roles: ['CS'] }, null, '/admin'],
    [{ roles: ['BUYER', 'CS'] }, null, '/admin'],
    [null, null, '/products'],
    [{ roles: [] }, undefined, '/products'],
  ])('without redirect, roles %o → %s', (user, redirect, expected) => {
    expect(postLoginPathFor(user, redirect)).toBe(expected)
  })

  it.each([
    [{ roles: ['BUYER'] }, '/cart', '/cart'],
    [{ roles: ['BUYER'] }, '/products/prd-1?variant=v1', '/products/prd-1?variant=v1'],
    [{ roles: ['BUYER'] }, '/checkout', '/checkout'],
    [{ roles: ['ADMINISTRATOR'] }, '/admin/orders?page=2', '/admin/orders?page=2'],
    [{ roles: ['CS'] }, '/admin/orders?page=2', '/admin/orders?page=2'],
  ])('honors valid internal redirect %s for %o', (user, redirect, expected) => {
    expect(postLoginPathFor(user, redirect)).toBe(expected)
  })

  it.each([
    'https://example.com',
    'https://evil.example',
    '//evil.example',
    '/\\evil.example',
    'javascript:alert(1)',
    '/\t/evil.example',
    'products',
    '/login',
    '/login/',
    '/login///',
    '/login/?redirect=/cart',
    '/LOGIN/',
    '/login?redirect=/cart',
  ])('ignores invalid or unsafe redirect %s', (unsafe) => {
    expect(postLoginPathFor({ roles: ['BUYER'] }, unsafe)).toBe('/products')
    expect(postLoginPathFor({ roles: ['SELLER'] }, unsafe)).toBe('/products')
    expect(postLoginPathFor({ roles: ['ADMINISTRATOR'] }, unsafe)).toBe('/admin')
    expect(postLoginPathFor({ roles: ['CS'] }, unsafe)).toBe('/admin')
  })
})
