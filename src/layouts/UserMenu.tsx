import {
  ClipboardList,
  Home,
  LayoutDashboard,
  LogOut,
  MapPin,
  MessageSquareWarning,
  ShieldAlert,
  Star,
  Store,
  User,
  UserRound,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import { logout } from '@/api/auth-fetch'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { hasRole, primaryRole } from '@/lib/auth/roles'
import type { SessionUser } from '@/lib/auth/session'

type UserMenuProps = {
  user: SessionUser | null
  /** Buyer: đủ mục mua sắm; ops (Seller/Admin): chỉ hồ sơ + đăng xuất. */
  variant: 'buyer' | 'ops'
}

export function UserMenu({ user, variant }: UserMenuProps) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const roleLabel = t(`roles.${primaryRole(user)}`)
  const isAdmin = hasRole(user, 'ADMINISTRATOR')
  const isCS = hasRole(user, 'CS')
  const isSeller = hasRole(user, 'SELLER')
  const isBuyer = hasRole(user, 'BUYER')
  const isPureCS = isCS && !isBuyer && !isSeller
  const initials = user?.fullName
    ?.trim()
    .split(/\s+/)
    .slice(-2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')

  async function handleLogout(allDevices: boolean) {
    await logout({ allDevices })
    navigate('/', { replace: true })
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {/* Không dùng aria-label: tên nút phải chứa chữ đang hiển thị (WCAG 2.5.3) → "Tài khoản <vai trò>". */}
        <Button variant="ghost" size="sm" className="gap-2 px-2">
          <span
            aria-hidden="true"
            className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-semibold text-primary"
          >
            {initials ? initials : <UserRound className="size-3.5" />}
          </span>
          <span className="sr-only">{t('account.menu')}</span>{' '}
          {/* < sm: chỉ ẩn trực quan (sr-only) để vai trò vẫn nằm trong tên nút. */}
          <span className="sr-only max-w-32 truncate sm:not-sr-only">{roleLabel}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="flex flex-col">
          <span>{roleLabel}</span>
          {user?.email && (
            <span className="truncate text-xs font-normal text-muted-foreground">{user.email}</span>
          )}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to="/account/profile">
            <User aria-hidden="true" />
            {t('account.profile')}
          </Link>
        </DropdownMenuItem>
        {variant === 'buyer' && !isPureCS && (
          <>
            <DropdownMenuItem asChild>
              <Link to="/account/addresses">
                <MapPin aria-hidden="true" />
                {t('account.addresses')}
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link to="/account/orders">
                <ClipboardList aria-hidden="true" />
                {t('account.orders')}
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link to="/account/reviews">
                <Star aria-hidden="true" />
                {t('account.reviews')}
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link to="/account/complaints">
                <MessageSquareWarning aria-hidden="true" />
                {t('account.complaints')}
              </Link>
            </DropdownMenuItem>
            {isSeller && (
              <DropdownMenuItem asChild>
                <Link to="/seller">
                  <Store aria-hidden="true" />
                  {t('portal.toSeller')}
                </Link>
              </DropdownMenuItem>
            )}
            {!isSeller && isBuyer && (
              <DropdownMenuItem asChild>
                <Link to="/seller-onboarding">
                  <Store aria-hidden="true" />
                  {t('account.becomeSeller')}
                </Link>
              </DropdownMenuItem>
            )}
          </>
        )}
        {isCS && (
          <DropdownMenuItem asChild>
            <Link to="/admin/complaints/queue">
              <ShieldAlert aria-hidden="true" />
              {t('portal.toComplaintsQueue')}
            </Link>
          </DropdownMenuItem>
        )}
        {isAdmin && (
          <>
            <DropdownMenuItem asChild>
              <Link to="/admin">
                <LayoutDashboard aria-hidden="true" />
                {t('portal.toAdmin')}
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link to="/">
                <Home aria-hidden="true" />
                {t('portal.toBuyer')}
              </Link>
            </DropdownMenuItem>
          </>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void handleLogout(false)}>
          <LogOut aria-hidden="true" />
          {t('account.logout')}
        </DropdownMenuItem>
        <DropdownMenuItem variant="destructive" onSelect={() => void handleLogout(true)}>
          <LogOut aria-hidden="true" />
          {t('account.logoutAllDevices')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
