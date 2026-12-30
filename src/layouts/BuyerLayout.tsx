import { useQueryClient } from '@tanstack/react-query'
import { LayoutDashboard, Menu, Search, ShoppingCart, Store } from 'lucide-react'
import { useState, useSyncExternalStore, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Outlet, useNavigate, useSearchParams } from 'react-router'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import type { CartView } from '@/features/cart-checkout-order/api'
import { NotificationBell } from '@/features/notifications'
import { hasAnyRole, hasRole, OPS_ROLES } from '@/lib/auth/roles'
import { useAuthSession } from '@/lib/auth/session'
import { env } from '@/lib/env'
import { cn } from '@/lib/utils'
import { InsideLayoutMainContext } from './layout-context'
import { BrandLogo, SkipToContent } from './shared'
import { UserMenu } from './UserMenu'

function useCachedCartCount(): number {
  const queryClient = useQueryClient()
  return useSyncExternalStore(
    (listener) => queryClient.getQueryCache().subscribe(listener),
    () => queryClient.getQueryData<CartView>(['cart'])?.totalItemCount ?? 0,
    () => 0,
  )
}

function SearchBox({ className }: { className?: string }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const currentQuery = params.get('q') ?? ''

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const q = String(new FormData(event.currentTarget).get('q') ?? '').trim()
    navigate(q ? `/products?q=${encodeURIComponent(q)}` : '/products')
  }

  return (
    <form
      role="search"
      onSubmit={handleSubmit}
      className={cn(
        'flex h-10 w-full items-center overflow-hidden rounded-md border border-input bg-background/70 transition-[border-color,box-shadow,background-color] duration-120 hover:border-slate-400 focus-within:border-primary focus-within:bg-card focus-within:ring-2 focus-within:ring-ring/25',
        className,
      )}
    >
      <label htmlFor="header-search" className="sr-only">
        {t('header.searchLabel')}
      </label>
      <input
        key={currentQuery}
        id="header-search"
        name="q"
        type="search"
        defaultValue={currentQuery}
        placeholder={t('header.searchPlaceholder')}
        className="h-full min-w-0 flex-1 bg-transparent px-3.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
      />
      <Button
        type="submit"
        className="h-full rounded-none border-l border-primary/20 px-4 shadow-none"
        aria-label={t('header.searchSubmit')}
      >
        <Search aria-hidden="true" />
      </Button>
    </form>
  )
}

/** Cổng Người mua (`/`): thoáng, header tìm kiếm luôn sẵn sàng cả desktop lẫn mobile (Brief §1.1, §5.2). */
export function BuyerLayout() {
  const { t } = useTranslation()
  const { accessToken, user } = useAuthSession()
  const isSeller = hasRole(user, 'SELLER')
  const isOps = hasAnyRole(user, OPS_ROLES)
  const cartCount = useCachedCartCount()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  // Trên mobile header chỉ còn logo, giỏ hàng, tài khoản và nút menu: các link còn lại nằm ở đây.
  const mobileLinks = [
    { to: '/products', label: t('header.browseProducts') },
    ...(accessToken ? [] : [{ to: '/register', label: t('account.register') }]),
    ...(isSeller ? [{ to: '/seller', label: t('portal.toSeller') }] : []),
    ...(isOps ? [{ to: '/admin', label: t('portal.toAdmin') }] : []),
  ]

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <SkipToContent />
      <header className="sticky top-0 z-40 border-b border-border bg-card">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-2.5 px-4 py-3 sm:px-6 lg:flex-nowrap">
          <BrandLogo to="/" />
          <SearchBox className="order-last basis-full lg:order-none lg:max-w-2xl lg:min-w-48 lg:flex-1 lg:basis-auto" />
          <nav aria-label={t('header.mainNav')} className="ml-auto flex shrink-0 items-center gap-1.5">
            <Link
              to="/products"
              className="soa-link hidden px-2 py-1 text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:inline-flex"
            >
              {t('header.browseProducts')}
            </Link>
            {isSeller && (
              <Button asChild variant="outline" size="sm" className="hidden sm:inline-flex">
                <Link to="/seller">
                  <Store aria-hidden="true" />
                  {t('portal.toSeller')}
                </Link>
              </Button>
            )}
            {isOps && (
              <Button asChild variant="outline" size="sm" className="hidden sm:inline-flex">
                <Link to="/admin">
                  <LayoutDashboard aria-hidden="true" />
                  {t('portal.toAdmin')}
                </Link>
              </Button>
            )}
            <Button asChild variant="ghost" size="icon" className="relative" aria-label={t('header.cart')}>
              <Link to="/cart">
                <ShoppingCart aria-hidden="true" />
                {cartCount > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-cta px-1 text-[10px] font-bold text-cta-foreground tabular-nums"
                  >
                    {cartCount > 99 ? '99+' : cartCount}
                  </span>
                )}
              </Link>
            </Button>
            {accessToken && <NotificationBell />}
            {accessToken ? (
              <UserMenu user={user} variant="buyer" />
            ) : (
              <>
                <Button asChild variant="ghost" size="sm">
                  <Link to="/login">{t('account.login')}</Link>
                </Button>
                <Button asChild size="sm" className="hidden sm:inline-flex">
                  <Link to="/register">{t('account.register')}</Link>
                </Button>
              </>
            )}
            <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="md:hidden" aria-label={t('header.openMenu')}>
                  <Menu aria-hidden="true" />
                </Button>
              </SheetTrigger>
              <SheetContent side="right" className="w-64 p-0">
                <SheetHeader className="border-b border-border">
                  <SheetTitle>{t('appName')}</SheetTitle>
                  <SheetDescription className="sr-only">{t('header.mainNav')}</SheetDescription>
                </SheetHeader>
                <nav aria-label={t('header.mainNav')} className="flex flex-col gap-1 p-2">
                  {mobileLinks.map((link) => (
                    <Button key={link.to} asChild variant="ghost" className="justify-start">
                      <Link to={link.to} onClick={() => setMobileMenuOpen(false)}>
                        {link.label}
                      </Link>
                    </Button>
                  ))}
                </nav>
              </SheetContent>
            </Sheet>
          </nav>
        </div>
      </header>

      <main id="main" className={cn('mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8', env.demoMode && 'pb-24')}>
        <InsideLayoutMainContext value>
          <Outlet />
        </InsideLayoutMainContext>
      </main>

      {/* Link footer cao tối thiểu 24px (min-h-6) — vùng bấm đủ lớn trên mobile (WCAG 2.5.8, Brief §4.1).
          Tiêu đề cột là h2: trang chỉ có h1 (VD /login) thì h3 sẽ nhảy cấp (heading-order). */}
      <footer className="mt-10 border-t border-border bg-card">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="grid grid-cols-1 gap-8 py-10 sm:grid-cols-2 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-5">
              <BrandLogo to="/" />
              <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">
                {t('footer.description')}
              </p>
            </div>

            <div className="space-y-3 lg:col-span-2">
              <h2 className="text-sm font-semibold text-foreground">{t('footer.columns.shopping')}</h2>
              <ul className="space-y-2 text-sm text-muted-foreground">
                <li>
                  <Link to="/products" className="soa-link inline-flex min-h-6 items-center hover:text-foreground">
                    {t('footer.links.allProducts')}
                  </Link>
                </li>
                <li>
                  <Link to="/products?sort=popular" className="soa-link inline-flex min-h-6 items-center hover:text-foreground">
                    {t('footer.links.popularProducts')}
                  </Link>
                </li>
                <li>
                  <Link to="/cart" className="soa-link inline-flex min-h-6 items-center hover:text-foreground">
                    {t('footer.links.cart')}
                  </Link>
                </li>
                {accessToken && (
                  <li>
                    <Link to="/account/orders" className="soa-link inline-flex min-h-6 items-center hover:text-foreground">
                      {t('footer.links.myOrders')}
                    </Link>
                  </li>
                )}
              </ul>
            </div>

            <div className="space-y-3 lg:col-span-2">
              <h2 className="text-sm font-semibold text-foreground">{t('footer.columns.partner')}</h2>
              <ul className="space-y-2 text-sm text-muted-foreground">
                <li>
                  <Link to="/seller-onboarding" className="soa-link inline-flex min-h-6 items-center hover:text-foreground">
                    {t('footer.links.becomeSeller')}
                  </Link>
                </li>
                <li>
                  <Link to="/seller" className="soa-link inline-flex min-h-6 items-center hover:text-foreground">
                    {t('footer.links.sellerPortal')}
                  </Link>
                </li>
                {!accessToken && (
                  <>
                    <li>
                      <Link to="/login" className="soa-link inline-flex min-h-6 items-center hover:text-foreground">
                        {t('footer.links.signIn')}
                      </Link>
                    </li>
                    <li>
                      <Link to="/register" className="soa-link inline-flex min-h-6 items-center hover:text-foreground">
                        {t('footer.links.createAccount')}
                      </Link>
                    </li>
                  </>
                )}
              </ul>
            </div>

            <div className="space-y-3 lg:col-span-3">
              <h2 className="text-sm font-semibold text-foreground">{t('footer.columns.trust')}</h2>
              <ul className="space-y-2 text-sm text-muted-foreground">
                <li>{t('footer.trustItems.splitByShop')}</li>
                <li>{t('footer.trustItems.singleCheckout')}</li>
                <li>{t('footer.trustItems.slaTransparency')}</li>
              </ul>
            </div>
          </div>

          <div className="flex flex-col gap-2 border-t border-border py-5 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
            <p>
              © {new Date().getFullYear()} {t('appName')} — {t('footer.tagline')}
            </p>
          </div>
        </div>
      </footer>
    </div>
  )
}
