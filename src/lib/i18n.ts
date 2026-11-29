import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import adminReports from '@/locales/vi/adminReports.json'
import catalog from '@/locales/vi/catalog.json'
import checkout from '@/locales/vi/checkout.json'
import common from '@/locales/vi/common.json'
import complaints from '@/locales/vi/complaints.json'
import nav from '@/locales/vi/nav.json'
import notifications from '@/locales/vi/notifications.json'
import orders from '@/locales/vi/orders.json'
import paymentShipping from '@/locales/vi/paymentShipping.json'
import reviews from '@/locales/vi/reviews.json'
import sellerOrders from '@/locales/vi/sellerOrders.json'
import sellerShop from '@/locales/vi/sellerShop.json'
import shared from '@/locales/vi/shared.json'
import status from '@/locales/vi/status.json'

// Toàn bộ chuỗi giao diện tách vào locales/vi/*.json (NFR-USA-001).
export const defaultNS = 'common'
export const resources = {
  vi: { common, complaints, nav, shared, status, catalog, checkout, orders, paymentShipping, sellerOrders, sellerShop, adminReports, reviews, notifications },
} as const

void i18n.use(initReactI18next).init({
  lng: 'vi',
  fallbackLng: 'vi',
  defaultNS,
  ns: ['common', 'complaints', 'nav', 'shared', 'status', 'catalog', 'checkout', 'orders', 'paymentShipping', 'sellerOrders', 'sellerShop', 'adminReports', 'reviews', 'notifications'],
  resources,
  interpolation: { escapeValue: false },
})

export default i18n
