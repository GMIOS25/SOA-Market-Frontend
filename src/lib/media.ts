import { env } from '@/lib/env'

/** Host chỉ truy cập được từ máy phát triển / trong cụm Docker. */
const INTERNAL_HOSTS = new Set(['localhost', '127.0.0.1', '0.0.0.0', '[::1]', 'host.docker.internal', 'minio', 'gateway'])

type MediaRoot = { origin: string; prefix: string }

/** Đường dẫn gốc (VD `/public-products`), không phải `//host` hay `/\host`. */
const ROOT_RELATIVE = /^\/(?!\/|\\)/

/** Bỏ bucket `public-*` cuối cùng, giữ tiền tố đường dẫn phía trước (VD `minio`). */
function prefixOf(path: string): string {
  const segments = path.replace(/\/+$/, '').split('/').filter(Boolean)
  const last = segments.at(-1)
  return (last?.startsWith('public-') ? segments.slice(0, -1) : segments).join('/')
}

/**
 * `VITE_MEDIA_BASE_URL` trỏ tới một bucket `public-*` (có thể nằm dưới một tiền tố đường dẫn, VD `/minio`).
 * Khi SPA chạy sau Traefik, giá trị này là đường dẫn gốc cùng origin với trang thay vì URL tuyệt đối.
 */
function mediaRoot(): MediaRoot | undefined {
  const configured = env.mediaBaseUrl.trim()
  if (!configured) return undefined
  if (ROOT_RELATIVE.test(configured)) return { origin: '', prefix: prefixOf(configured) }
  try {
    const url = new URL(configured)
    return { origin: url.origin, prefix: prefixOf(url.pathname) }
  } catch {
    return undefined
  }
}

function joinRoot(root: MediaRoot, path: string): string {
  return `${root.origin}${root.prefix ? `/${root.prefix}` : ''}${path}`
}

/**
 * Đổi `imageRef` / URL ảnh từ API thành URL tải được. API đang trả về 3 dạng: object key (`products/<shopId>/<file>`),
 * key kèm bucket (`public-products/products/...`) và URL tuyệt đối — trong đó URL trỏ thẳng tới MinIO nội bộ
 * (`http://localhost:9000/...`) không mở được từ máy người mua.
 * Trả `undefined` khi không có ảnh hoặc chưa cấu hình nguồn ảnh để UI vẽ nền giữ chỗ.
 */
export function resolveMediaUrl(ref?: string | null, bucket: string = 'public-products'): string | undefined {
  const value = ref?.trim()
  if (!value) return undefined
  const root = mediaRoot()

  if (/^https?:\/\//i.test(value)) {
    let url: URL
    try {
      url = new URL(value)
    } catch {
      return undefined
    }
    const sameOrigin = typeof window !== 'undefined' && window.location.origin === url.origin
    if (!INTERNAL_HOSTS.has(url.hostname) || sameOrigin) return value
    return root ? joinRoot(root, url.pathname) : undefined
  }

  // Scheme lạ (`javascript:`, `data:`) hoặc protocol-relative (`//host`) không được đưa vào src.
  if (/^[a-z][a-z0-9+.-]*:/i.test(value) || value.startsWith('//') || value.startsWith('/\\')) return undefined
  const key = value.replace(/^\/+/, '')
  const bucketPrefix = `${bucket.toLowerCase()}/`
  const fullPrefix = root?.prefix ? `${root.prefix.toLowerCase()}/${bucketPrefix}` : ''
  const withoutBucket =
    fullPrefix && key.toLowerCase().startsWith(fullPrefix)
      ? key.slice(fullPrefix.length)
      : key.toLowerCase().startsWith(bucketPrefix)
        ? key.slice(bucketPrefix.length)
        : key
  return root && withoutBucket ? `${joinRoot(root, `/${bucket}`)}/${withoutBucket}` : undefined
}

export function productImageUrl(imageRef?: string | null): string | undefined {
  return resolveMediaUrl(imageRef, 'public-products')
}

export function shopLogoUrl(logoUrl?: string | null): string | undefined {
  return resolveMediaUrl(logoUrl, 'public-shops')
}
