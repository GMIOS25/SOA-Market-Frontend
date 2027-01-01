import {
  Bell,
  ClipboardList,
  Heart,
  MapPin,
  MessageCircle,
  MessageSquareWarning,
  ShieldCheck,
  Star,
  Store,
  TicketPercent,
  User,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'
import { hasRole } from '@/lib/auth/roles'
import { useAuthSession } from '@/lib/auth/session'
import { env, type FeatureFlagKey } from '@/lib/env'
import { cn } from '@/lib/utils'

function isFlagEnabled(flag?: FeatureFlagKey): boolean {
  return !flag || env.features?.[flag] === true
}

type AccountNavItem = {
  to: string
  labelKey:
    | 'account.profile'
    | 'account.addresses'
    | 'account.orders'
    | 'account.reviews'
    | 'account.complaints'
    | 'account.security'
    | 'account.wishlist'
    | 'account.followingShops'
    | 'account.vouchers'
    | 'account.messages'
    | 'header.notifications'
  icon: typeof User
  buyerOnly?: boolean
  matchPrefix?: boolean
  featureFlag?: FeatureFlagKey
}

const ACCOUNT_NAV_ITEMS: AccountNavItem[] = [
  { to: '/account/profile', labelKey: 'account.profile', icon: User },
  { to: '/account/addresses', labelKey: 'account.addresses', icon: MapPin },
  { to: '/account/orders', labelKey: 'account.orders', icon: ClipboardList, buyerOnly: true, matchPrefix: true },
  { to: '/account/reviews', labelKey: 'account.reviews', icon: Star, buyerOnly: true, matchPrefix: true },
  { to: '/account/complaints', labelKey: 'account.complaints', icon: MessageSquareWarning, buyerOnly: true, matchPrefix: true },
  { to: '/account/notifications', labelKey: 'header.notifications', icon: Bell, matchPrefix: true },
  { to: '/account/security', labelKey: 'account.security', icon: ShieldCheck, matchPrefix: true, featureFlag: 'v2Security' },
  { to: '/account/wishlist', labelKey: 'account.wishlist', icon: Heart, buyerOnly: true, matchPrefix: true, featureFlag: 'v2Wishlist' },
  { to: '/account/following-shops', labelKey: 'account.followingShops', icon: Store, buyerOnly: true, matchPrefix: true, featureFlag: 'v2Following' },
  { to: '/account/vouchers', labelKey: 'account.vouchers', icon: TicketPercent, buyerOnly: true, matchPrefix: true, featureFlag: 'v2Promotions' },
  { to: '/messages', labelKey: 'account.messages', icon: MessageCircle, matchPrefix: true, featureFlag: 'v2Chat' },
]

export type AccountNavProps = {
  className?: string
}

/** Thanh điều hướng thống nhất cho khu vực `/account/*` (REQ-QOL-013, mở rộng slot v2 V2-P0-T11.3). */
export function AccountNav({ className }: AccountNavProps) {
  const { t } = useTranslation()
  const location = useLocation()
  const { user } = useAuthSession()
  const isBuyer = hasRole(user, 'BUYER')

  const items = ACCOUNT_NAV_ITEMS.filter((item) => (!item.buyerOnly || isBuyer) && isFlagEnabled(item.featureFlag))

  return (
    <nav
      aria-label={t('account.menu')}
      className={cn(
        'flex items-center gap-1 overflow-x-auto rounded-lg border border-border bg-card p-1 whitespace-nowrap',
        className,
      )}
    >
      {items.map((item) => {
        const active = item.matchPrefix
          ? location.pathname === item.to || location.pathname.startsWith(`${item.to}/`)
          : location.pathname === item.to
        const Icon = item.icon
        return (
          <Link
            key={item.to}
            to={item.to}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-3 text-sm font-medium transition-colors duration-120 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:outline-none',
              active
                ? 'bg-primary-soft text-primary'
                : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
            )}
          >
            <Icon className="size-4 shrink-0" aria-hidden="true" />
            <span>{t(item.labelKey)}</span>
          </Link>
        )
      })}
    </nav>
  )
}
