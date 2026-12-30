/**
 * Chế độ trình diễn: thanh Demo SOA, cổng MockPayment ở bước thanh toán, proxy mock cục bộ.
 * Mặc định tắt; bản production không được bật.
 */
const demoMode = import.meta.env.VITE_DEMO_MODE === 'true'
const allowDevDemoTokens = import.meta.env.DEV && demoMode

/**
 * Nguồn ảnh công khai: API trả `imageRef` dạng object key (VD `products/<shopId>/<uuid>.jpg`) trong bucket
 * `public-products` của MinIO (cho tải nặc danh), nên phải ghép với URL này. Để trống trong bản build production
 * = hiện nền thay thế ảnh. Dev mặc định về MinIO của docker-compose backend (README backend: `localhost:9000`).
 */
const mediaBaseUrl = (
  import.meta.env.VITE_MEDIA_BASE_URL ??
  (import.meta.env.DEV ? 'http://localhost:9000/public-products' : '')
).replace(/\/+$/, '')

export const features = {
  v2Security: import.meta.env.VITE_FEATURE_V2_SECURITY !== 'false',
  v2Wishlist: import.meta.env.VITE_FEATURE_V2_WISHLIST === 'true',
  v2Following: import.meta.env.VITE_FEATURE_V2_FOLLOWING === 'true',
  v2Promotions: import.meta.env.VITE_FEATURE_V2_PROMOTIONS === 'true',
  v2Chat: import.meta.env.VITE_FEATURE_V2_CHAT === 'true',
  v2Questions: import.meta.env.VITE_FEATURE_V2_QUESTIONS === 'true',
  v2Analytics: import.meta.env.VITE_FEATURE_V2_ANALYTICS === 'true',
} as const

export type FeatureFlagKey = keyof typeof features

export function isFeatureEnabled(flag?: FeatureFlagKey): boolean {
  return !flag || features[flag]
}

export const env = {
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL ?? '',
  demoMode,
  paymentDemoToken: allowDevDemoTokens ? (import.meta.env.VITE_PAYMENT_DEMO_TOKEN ?? '') : '',
  shippingDemoToken: allowDevDemoTokens ? (import.meta.env.VITE_SHIPPING_DEMO_TOKEN ?? '') : '',
  mediaBaseUrl,
  mailpitUrl: import.meta.env.VITE_DEMO_MAILPIT_URL || 'http://localhost:8025',
  consulUrl: import.meta.env.VITE_DEMO_CONSUL_URL || 'http://localhost:8500',
  grafanaUrl: import.meta.env.VITE_DEMO_GRAFANA_URL || 'http://localhost:3000',
  traefikUrl: import.meta.env.VITE_DEMO_TRAEFIK_URL || 'http://localhost:8088',
  minioUrl: import.meta.env.VITE_DEMO_MINIO_URL || 'http://localhost:9001',
  features,
} as const
