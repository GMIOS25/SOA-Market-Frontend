import type { ReactElement } from 'react'
import type { RouteObject } from 'react-router'
import { Skeleton } from '@/components/ui/skeleton'
import { HomePage, ProductDetailPage, ProductSearchPage } from '@/features/catalog-inventory'
import { BuyerLayout } from '@/layouts/BuyerLayout'
import { RootLayout } from '@/layouts/RootLayout'
import { OPS_ROLES } from '@/lib/auth/roles'
import { env, type FeatureFlagKey } from '@/lib/env'
import { NotFoundPage } from '@/pages/NotFoundPage'

function isFlagEnabled(flag?: FeatureFlagKey): boolean {
  return !flag || env.features?.[flag] === true
}
import { RouteErrorPage } from '@/pages/RouteErrorPage'
import { AdminIndexGate, ProductAliasRedirect, Redirect, RequireAuth, RequireRole } from './guards'
import { ADMIN_NAV, SELLER_NAV, type NavGroup, type NavItemId } from './navigation'

/*
 * Bản đồ route đầy đủ của 03-App-Flow §1 (B1–B16, S1–S7, A1–A13).
 * Storefront chính (/, /products, /products/:id) tải trực tiếp; các luồng Auth, Checkout, Seller,
 * Admin/CSKH dùng code-splitting theo route (`lazy`) để tối ưu kích thước bundle ban đầu (T3-14).
 */

type LazyElementLoader = () => Promise<ReactElement>

function lazyPage(loader: LazyElementLoader): NonNullable<RouteObject['lazy']> {
  return async () => ({ element: await loader() })
}

function RouteFallback() {
  return (
    <div className="space-y-4 py-4" aria-busy="true">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-40 w-full rounded-lg" />
      <Skeleton className="h-32 w-full rounded-lg" />
    </div>
  )
}

/**
 * Route của Seller/Admin sinh từ cấu hình menu: `roles` của mục menu chính là route guard,
 * nên menu và quyền truy cập không thể lệch nhau. Record bắt buộc khai báo loader cho mọi mục menu.
 */
function routesFromNav(base: string, groups: NavGroup[], pages: Partial<Record<NavItemId, LazyElementLoader>>) {
  return groups
    .flatMap((group) => group.items)
    .filter((item) => isFlagEnabled(item.featureFlag))
    .map((item): RouteObject => {
      const loader = pages[item.id]
      if (!loader) throw new Error(`router: mục menu "${item.id}" (${item.to}) chưa khai báo màn hình`)
      const lazy = async () => ({ element: await loader() })
      return {
        path: item.to === base ? '' : item.to.slice(base.length + 1),
        element: <RequireRole roles={item.roles} />,
        children: [{ index: true, lazy }],
      }
    })
}

const SELLER_PAGES: Partial<Record<NavItemId, LazyElementLoader>> = {
  sellerDashboard: async () => {
    const { SellerDashboardPage } = await import('@/features/admin-reports/SellerDashboardPage')
    return <SellerDashboardPage />
  },
  sellerShop: async () => {
    const { SellerShopPage } = await import('@/features/seller-shop/pages/SellerShopPage')
    return <SellerShopPage />
  },
  sellerProducts: async () => {
    const { SellerProductsPage } = await import('@/features/catalog-inventory/pages/SellerProductsPage')
    return <SellerProductsPage />
  },
  sellerInventory: async () => {
    const { SellerInventoryPage } = await import('@/features/catalog-inventory/pages/SellerInventoryPage')
    return <SellerInventoryPage />
  },
  sellerOrders: async () => {
    const { SellerOrdersPage } = await import('@/features/cart-checkout-order')
    return <SellerOrdersPage />
  },
  sellerReviews: async () => {
    const { SellerReviewsPage } = await import('@/features/reviews/pages/SellerReviewsPage')
    return <SellerReviewsPage />
  },
  sellerComplaints: async () => {
    const { SellerComplaintsPage } = await import('@/features/complaints')
    return <SellerComplaintsPage />
  },
  sellerVouchers: async () => {
    const { FeaturePlaceholderPage } = await import('@/pages/FeaturePlaceholderPage')
    return <FeaturePlaceholderPage title="Mã giảm giá" owner="Phase 2 — SVC-PRM" />
  },
  sellerMessages: async () => {
    const { FeaturePlaceholderPage } = await import('@/pages/FeaturePlaceholderPage')
    return <FeaturePlaceholderPage title="Tin nhắn" owner="Phase 3 — SVC-CHT" />
  },
  sellerQuestions: async () => {
    const { FeaturePlaceholderPage } = await import('@/pages/FeaturePlaceholderPage')
    return <FeaturePlaceholderPage title="Hỏi đáp sản phẩm" owner="Phase 3 — SVC-REV" />
  },
  sellerAnalyticsProducts: async () => {
    const { FeaturePlaceholderPage } = await import('@/pages/FeaturePlaceholderPage')
    return <FeaturePlaceholderPage title="Phân tích sản phẩm" owner="Phase 2 — SVC-RPT" />
  },
}

const ADMIN_PAGES: Partial<Record<NavItemId, LazyElementLoader>> = {
  adminDashboard: async () => {
    const { AdminDashboardPage } = await import('@/features/admin-reports/AdminDashboardPage')
    return <AdminDashboardPage />
  },
  adminSellerApplications: async () => {
    const { AdminSellerApplicationsPage } = await import('@/features/seller-shop/pages/AdminSellerApplicationsPage')
    return <AdminSellerApplicationsPage />
  },
  adminOrders: async () => {
    const { AdminOrdersPage } = await import('@/features/admin-reports/AdminOrdersPage')
    return <AdminOrdersPage />
  },
  adminTransactions: async () => {
    const { AdminTransactionsPage } = await import('@/features/admin-reports/AdminTransactionsPage')
    return <AdminTransactionsPage />
  },
  adminExceptions: async () => {
    const { AdminExceptionsPage } = await import('@/features/payment-shipping')
    return <AdminExceptionsPage />
  },
  adminCategories: async () => {
    const { AdminCategoriesPage } = await import('@/features/catalog-inventory/pages/AdminCategoriesPage')
    return <AdminCategoriesPage />
  },
  adminUsers: async () => {
    const { AdminUsersPage } = await import('@/features/auth-profile/pages/AdminUsersPage')
    return <AdminUsersPage />
  },
  adminShops: async () => {
    const { AdminShopsPage } = await import('@/features/seller-shop/pages/AdminShopsPage')
    return <AdminShopsPage />
  },
  adminModerationProducts: async () => {
    const { AdminProductModerationPage } = await import('@/features/catalog-inventory/pages/AdminProductModerationPage')
    return <AdminProductModerationPage />
  },
  adminModerationReviews: async () => {
    const { AdminReviewModerationPage } = await import('@/features/reviews/pages/AdminReviewModerationPage')
    return <AdminReviewModerationPage />
  },
  adminComplaintsQueue: async () => {
    const { AdminComplaintsQueuePage } = await import('@/features/complaints')
    return <AdminComplaintsQueuePage />
  },
  adminParams: async () => {
    const { AdminParamsPage } = await import('@/features/admin-reports/AdminParamsPage')
    return <AdminParamsPage />
  },
  adminAuditLogs: async () => {
    const { AdminAuditLogsPage } = await import('@/features/admin-reports/AdminAuditLogsPage')
    return <AdminAuditLogsPage />
  },
  adminSystem: async () => {
    const { AdminSystemPage } = await import('@/features/admin-reports/AdminSystemPage')
    return <AdminSystemPage />
  },
  adminPromotions: async () => {
    const { FeaturePlaceholderPage } = await import('@/pages/FeaturePlaceholderPage')
    return <FeaturePlaceholderPage title="Khuyến mãi & Flash Sale" owner="Phase 5 — SVC-PRM" />
  },
}

const adminRoutes = routesFromNav('/admin', ADMIN_NAV, ADMIN_PAGES).map((route) =>
  route.path === '' && route.element
    ? { ...route, element: <AdminIndexGate dashboard={route.element as ReactElement} /> }
    : route,
)

export const routes: RouteObject[] = [
  {
    element: <RootLayout />,
    // Lỗi khi render bất kỳ trang nào → trang lỗi tiếng Việt thay vì màn hình stack trace mặc định của React Router.
    errorElement: <RouteErrorPage />,
    HydrateFallback: RouteFallback,
    children: [
      // ---------- Cổng Người mua & Khách (B1–B16) ----------
      {
        element: <BuyerLayout />,
        children: [
          { index: true, element: <HomePage /> },
          { path: 'product', element: <ProductAliasRedirect /> },
          { path: 'products', element: <ProductSearchPage /> },
          { path: 'products/:id', element: <ProductDetailPage /> },
          {
            path: 'shops/:id',
            lazy: lazyPage(async () => {
              const { PublicShopPage } = await import('@/features/seller-shop/pages/PublicShopPage')
              return <PublicShopPage />
            }),
          },

          // Cụm xác thực (T1-06) — LoginPage tự điều hướng sau khi đăng nhập nên không bọc guard "chỉ cho khách".
          {
            path: 'login',
            lazy: lazyPage(async () => {
              const { LoginPage } = await import('@/features/auth-profile/pages/LoginPage')
              return <LoginPage />
            }),
          },
          {
            path: 'register',
            lazy: lazyPage(async () => {
              const { RegisterPage } = await import('@/features/auth-profile/pages/RegisterPage')
              return <RegisterPage />
            }),
          },
          {
            path: 'verify-otp',
            lazy: lazyPage(async () => {
              const { VerifyOtpPage } = await import('@/features/auth-profile/pages/VerifyOtpPage')
              return <VerifyOtpPage />
            }),
          },
          {
            path: 'forgot-password',
            lazy: lazyPage(async () => {
              const { ForgotPasswordPage } = await import('@/features/auth-profile/pages/ForgotPasswordPage')
              return <ForgotPasswordPage />
            }),
          },
          {
            path: 'reset-password',
            lazy: lazyPage(async () => {
              const { ResetPasswordPage } = await import('@/features/auth-profile/pages/ResetPasswordPage')
              return <ResetPasswordPage />
            }),
          },

          {
            element: <RequireAuth />,
            children: [
              {
                path: 'account/profile',
                lazy: lazyPage(async () => {
                  const { ProfilePage } = await import('@/features/auth-profile/pages/ProfilePage')
                  return <ProfilePage />
                }),
              },
              {
                path: 'account/addresses',
                lazy: lazyPage(async () => {
                  const { AddressesPage } = await import('@/features/auth-profile/pages/AddressesPage')
                  return <AddressesPage />
                }),
              },
              {
                path: 'account/notifications',
                lazy: lazyPage(async () => {
                  const { NotificationsPage } = await import('@/features/notifications')
                  return <NotificationsPage />
                }),
              },
              ...(isFlagEnabled('v2Security')
                ? [
                    {
                      path: 'account/security',
                      lazy: lazyPage(async () => {
                        const { FeaturePlaceholderPage } = await import('@/pages/FeaturePlaceholderPage')
                        return <FeaturePlaceholderPage title="Bảo mật & 2FA" owner="Phase 1 — SVC-IDN" />
                      }),
                    } satisfies RouteObject,
                  ]
                : []),
              ...(isFlagEnabled('v2Chat')
                ? [
                    {
                      path: 'messages',
                      lazy: lazyPage(async () => {
                        const { FeaturePlaceholderPage } = await import('@/pages/FeaturePlaceholderPage')
                        return <FeaturePlaceholderPage title="Tin nhắn" owner="Phase 3 — SVC-CHT" />
                      }),
                    } satisfies RouteObject,
                  ]
                : []),
            ],
          },

          {
            // Không có giỏ hàng khách vãng lai (ASM-09): giỏ & đơn yêu cầu vai trò BUYER.
            element: <RequireRole roles={['BUYER']} />,
            children: [
              {
                path: 'cart',
                lazy: lazyPage(async () => {
                  const { CartPage } = await import('@/features/cart-checkout-order')
                  return <CartPage />
                }),
              },
              {
                path: 'checkout',
                lazy: lazyPage(async () => {
                  const { CheckoutPage } = await import('@/features/cart-checkout-order')
                  return <CheckoutPage />
                }),
              },
              {
                path: 'checkout/result',
                lazy: lazyPage(async () => {
                  const { CheckoutResultPage } = await import('@/features/payment-shipping/CheckoutResultPage')
                  return <CheckoutResultPage />
                }),
              },
              {
                path: 'account/orders',
                lazy: lazyPage(async () => {
                  const { BuyerOrdersPage } = await import('@/features/cart-checkout-order')
                  return <BuyerOrdersPage />
                }),
              },
              {
                path: 'account/orders/:id',
                lazy: lazyPage(async () => {
                  const { BuyerOrderDetailPage } = await import('@/features/cart-checkout-order')
                  return <BuyerOrderDetailPage />
                }),
              },
              {
                path: 'account/reviews',
                lazy: lazyPage(async () => {
                  const { MyReviewsPage } = await import('@/features/reviews/pages/MyReviewsPage')
                  return <MyReviewsPage />
                }),
              },
              {
                path: 'account/complaints',
                lazy: lazyPage(async () => {
                  const { BuyerComplaintsPage } = await import('@/features/complaints')
                  return <BuyerComplaintsPage />
                }),
              },
              {
                path: 'account/complaints/:id',
                lazy: lazyPage(async () => {
                  const { BuyerComplaintDetailPage } = await import('@/features/complaints')
                  return <BuyerComplaintDetailPage />
                }),
              },
              {
                path: 'seller-onboarding',
                lazy: lazyPage(async () => {
                  const { SellerOnboardingPage } = await import('@/features/seller-shop/pages/SellerOnboardingPage')
                  return <SellerOnboardingPage />
                }),
              },
              ...(isFlagEnabled('v2Wishlist')
                ? [
                    {
                      path: 'account/wishlist',
                      lazy: lazyPage(async () => {
                        const { FeaturePlaceholderPage } = await import('@/pages/FeaturePlaceholderPage')
                        return <FeaturePlaceholderPage title="Sản phẩm yêu thích" owner="Phase 2 — SVC-PRD" />
                      }),
                    } satisfies RouteObject,
                  ]
                : []),
              ...(isFlagEnabled('v2Following')
                ? [
                    {
                      path: 'account/following-shops',
                      lazy: lazyPage(async () => {
                        const { FeaturePlaceholderPage } = await import('@/pages/FeaturePlaceholderPage')
                        return <FeaturePlaceholderPage title="Gian hàng theo dõi" owner="Phase 3 — SVC-SEL" />
                      }),
                    } satisfies RouteObject,
                  ]
                : []),
              ...(isFlagEnabled('v2Promotions')
                ? [
                    {
                      path: 'account/vouchers',
                      lazy: lazyPage(async () => {
                        const { FeaturePlaceholderPage } = await import('@/pages/FeaturePlaceholderPage')
                        return <FeaturePlaceholderPage title="Ví mã giảm giá" owner="Phase 2 — SVC-PRM" />
                      }),
                    } satisfies RouteObject,
                  ]
                : []),
            ],
          },
        ],
      },

      // ---------- Cổng Nhà bán (S1–S7) ----------
      {
        path: 'seller',
        lazy: lazyPage(async () => {
          const { SellerLayout } = await import('@/layouts/SellerLayout')
          return (
            <RequireRole roles={['SELLER']}>
              <SellerLayout />
            </RequireRole>
          )
        }),
        children: [
          ...routesFromNav('/seller', SELLER_NAV, SELLER_PAGES),
          {
            path: 'products/new',
            lazy: lazyPage(async () => {
              const { SellerProductFormPage } = await import('@/features/catalog-inventory/pages/SellerProductFormPage')
              return <SellerProductFormPage />
            }),
          },
          {
            path: 'products/:id/edit',
            lazy: lazyPage(async () => {
              const { SellerProductFormPage } = await import('@/features/catalog-inventory/pages/SellerProductFormPage')
              return <SellerProductFormPage />
            }),
          },
          {
            path: 'orders/:id',
            lazy: lazyPage(async () => {
              const { SellerOrderDetailPage } = await import('@/features/cart-checkout-order')
              return <SellerOrderDetailPage />
            }),
          },
          {
            path: 'complaints/:id',
            lazy: lazyPage(async () => {
              const { SellerComplaintDetailPage } = await import('@/features/complaints')
              return <SellerComplaintDetailPage />
            }),
          },
        ],
      },

      // ---------- Cổng Quản trị – CSKH (A1–A13) ----------
      {
        path: 'admin',
        lazy: lazyPage(async () => {
          const { AdminLayout } = await import('@/layouts/AdminLayout')
          return (
            <RequireRole roles={OPS_ROLES}>
              <AdminLayout />
            </RequireRole>
          )
        }),
        children: [
          ...adminRoutes,
          { path: 'complaints', element: <Redirect to="/admin/complaints/queue" /> },
          {
            path: 'complaints/:id',
            lazy: lazyPage(async () => {
              const { AdminComplaintWorkspacePage } = await import('@/features/complaints')
              return (
                <RequireRole roles={OPS_ROLES}>
                  <AdminComplaintWorkspacePage />
                </RequireRole>
              )
            }),
          },
        ],
      },

      // Preview 6 component dùng chung (T2-04) — chỉ ở `npm run dev`, bị loại khỏi bản build production.
      ...(import.meta.env.DEV
        ? [
            {
              path: 'dev/components',
              lazy: async () => ({
                Component: (await import('@/pages/dev/ComponentsPreviewPage')).ComponentsPreviewPage,
              }),
            } satisfies RouteObject,
          ]
        : []),

      {
        element: <BuyerLayout />,
        children: [{ path: '*', element: <NotFoundPage /> }],
      },
    ],
  },
]
