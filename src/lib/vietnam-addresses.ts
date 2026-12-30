import { createApiClient } from '@/api/client'
import { unwrap } from '@/api/errors'
import type { SvcIdn } from '@/api/generated'

export type ProvinceDTO = SvcIdn.components['schemas']['ProvinceDTO']
export type WardDTO = SvcIdn.components['schemas']['WardDTO']

export type LocationProvince = ProvinceDTO & {
  normalizedName: string
  canonicalKey: string
  searchText: string
}

export type LocationWard = WardDTO & {
  normalizedName: string
  canonicalKey: string
  searchText: string
}

export type ProvincesLoader = () => Promise<LocationProvince[]>
export type WardsLoader = (provinceCode: string) => Promise<LocationWard[]>

const ADMIN_PREFIX_TOKENS: ReadonlyArray<readonly string[]> = [
  ['thanh', 'pho'],
  ['thi', 'xa'],
  ['thi', 'tran'],
  ['dac', 'khu'],
  ['tp'],
  ['tinh'],
  ['quan'],
  ['huyen'],
  ['phuong'],
  ['xa'],
]

const SHORTHAND_PREFIX_RULES: ReadonlyArray<readonly [RegExp, string]> = [
  [/^tp\s+/, 'thanh pho '],
  [/^tx\s+/, 'thi xa '],
  [/^tt\s+/, 'thi tran '],
  [/^q\s+/, 'quan '],
  [/^h\s+/, 'huyen '],
  [/^p\s+/, 'phuong '],
  [/^x\s+/, 'xa '],
]

const CANONICAL_ALIASES: Record<string, string> = {
  hcm: 'hochiminh',
  hochiminh: 'hochiminh',
  saigon: 'hochiminh',
  tphcm: 'hochiminh',
  hn: 'hanoi',
  hanoi: 'hanoi',
  thudohanoi: 'hanoi',
  brvt: 'bariavungtau',
  bariavungtau: 'bariavungtau',
  vungtau: 'bariavungtau',
  hue: 'thuathienhue',
  thuathienhue: 'thuathienhue',
  dn: 'danang',
  danang: 'danang',
  hp: 'haiphong',
  haiphong: 'haiphong',
  ct: 'cantho',
  cantho: 'cantho',
}

const PROVINCE_SEARCH_ALIASES: Record<string, readonly string[]> = {
  hochiminh: ['hcm', 'tphcm', 'tp hcm', 'sai gon', 'saigon'],
  hanoi: ['hn', 'thu do ha noi'],
  danang: ['dn'],
  haiphong: ['hp'],
  cantho: ['ct'],
  bariavungtau: ['brvt', 'vung tau', 'ba ria vung tau'],
  thuathienhue: ['thua thien hue', 'hue'],
}

const locationsClient = createApiClient<SvcIdn.paths>()

/** Chuẩn hóa chuỗi tiếng Việt để tìm kiếm không phân biệt dấu, chữ hoa/thường và ký tự đặc biệt. */
export function normalizeVietnameseSearch(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

/** Mở rộng tiền tố viết tắt phổ biến (VD: "tp ho chi minh" → "thanh pho ho chi minh"). */
export function expandAdminPrefix(normalized: string): string {
  for (const [pattern, replacement] of SHORTHAND_PREFIX_RULES) {
    if (pattern.test(normalized)) {
      return normalized.replace(pattern, replacement)
    }
  }
  return normalized
}

function stripLeadingAdminPrefix(normalized: string): string {
  if (!normalized) return ''
  const tokens = normalized.split(/\s+/)
  for (const prefix of ADMIN_PREFIX_TOKENS) {
    if (tokens.length > prefix.length && prefix.every((p, idx) => tokens[idx] === p)) {
      return tokens.slice(prefix.length).join(' ')
    }
  }
  return tokens.join(' ')
}

/**
 * Khóa chuẩn hóa địa danh tương thích với `CanonicalLocationKey` ở `svc-shp/fallback.go`,
 * hỗ trợ đối chiếu dữ liệu địa chỉ cũ hoặc viết tắt (VD: "TP.HCM", "Hà Nội", "Thừa Thiên Huế").
 */
export function canonicalLocationKey(raw: string): string {
  const normalized = normalizeVietnameseSearch(raw)
  if (!normalized) return ''
  const bare = stripLeadingAdminPrefix(normalized)
  const joined = bare.replace(/\s+/g, '')
  return CANONICAL_ALIASES[joined] ?? joined
}

function buildSearchText(
  normalizedFullName: string,
  bareName: string,
  canonicalKey: string,
  slug: string,
  extraAliases?: readonly string[],
): string {
  const parts = new Set<string>()
  if (normalizedFullName) {
    parts.add(normalizedFullName)
    parts.add(normalizedFullName.replace(/\s+/g, ''))
    if (normalizedFullName.startsWith('thanh pho ') && bareName) {
      parts.add(`tp ${bareName}`)
    } else if (normalizedFullName.startsWith('thi xa ') && bareName) {
      parts.add(`tx ${bareName}`)
    } else if (normalizedFullName.startsWith('thi tran ') && bareName) {
      parts.add(`tt ${bareName}`)
    }
  }
  if (bareName) {
    parts.add(bareName)
    parts.add(bareName.replace(/\s+/g, ''))
  }
  if (canonicalKey) {
    parts.add(canonicalKey)
  }
  if (slug) {
    parts.add(slug.replace(/-/g, ' ').toLowerCase())
  }
  if (extraAliases) {
    for (const alias of extraAliases) {
      if (alias) parts.add(alias)
    }
  }
  return Array.from(parts).join(' ')
}

export function toLocationProvince(dto: ProvinceDTO): LocationProvince {
  const normalizedName = normalizeVietnameseSearch(dto.fullName)
  const bare = stripLeadingAdminPrefix(normalizedName)
  const key = canonicalLocationKey(dto.fullName)
  return {
    ...dto,
    normalizedName,
    canonicalKey: key,
    searchText: buildSearchText(normalizedName, bare, key, dto.slug, PROVINCE_SEARCH_ALIASES[key]),
  }
}

export function toLocationWard(dto: WardDTO): LocationWard {
  const normalizedName = normalizeVietnameseSearch(dto.fullName)
  const bare = stripLeadingAdminPrefix(normalizedName)
  const key = canonicalLocationKey(dto.fullName)
  return {
    ...dto,
    normalizedName,
    canonicalKey: key,
    searchText: buildSearchText(normalizedName, bare, key, dto.slug),
  }
}

/** Gọi API công khai `GET /v1/locations/provinces` (34 Tỉnh/Thành phố theo mô hình 2 cấp). */
export async function apiListProvinces(): Promise<LocationProvince[]> {
  const res = await unwrap(locationsClient.GET('/v1/locations/provinces'))
  return (res.data ?? []).map(toLocationProvince)
}

/** Gọi API công khai `GET /v1/locations/provinces/{code}/wards`. */
export async function apiListWardsByProvince(provinceCode: string): Promise<LocationWard[]> {
  const res = await unwrap(
    locationsClient.GET('/v1/locations/provinces/{code}/wards', {
      params: { path: { code: provinceCode } },
    }),
  )
  return (res.data ?? []).map(toLocationWard)
}

function matchRank(
  item: { name: string; fullName?: string; searchText: string; normalizedName?: string },
  nq: string,
): number {
  const target = item.fullName ?? item.name
  const norm = item.normalizedName ?? normalizeVietnameseSearch(target)
  const bare = stripLeadingAdminPrefix(norm)
  if (norm === nq || bare === nq) return 0
  if (norm.startsWith(nq) || bare.startsWith(nq)) return 1
  if (norm.includes(nq) || bare.includes(nq)) return 2
  return 3
}

/** Lọc và xếp hạng danh sách địa điểm theo từ khóa (hỗ trợ tiếng Việt có dấu và không dấu). */
export function filterLocationOptions<
  T extends { name: string; fullName?: string; searchText: string; normalizedName?: string },
>(items: readonly T[], query: string): T[] {
  const nq = normalizeVietnameseSearch(query)
  if (!nq) return [...items]
  const tokens = nq.split(/\s+/).filter(Boolean)

  const matched: Array<{ item: T; rank: number; index: number }> = []
  for (let index = 0; index < items.length; index++) {
    const item = items[index]
    if (!item) continue
    if (item.searchText.includes(nq) || tokens.every((tok) => item.searchText.includes(tok))) {
      matched.push({ item, rank: matchRank(item, nq), index })
    }
  }
  matched.sort((a, b) => a.rank - b.rank || a.index - b.index)
  return matched.map((entry) => entry.item)
}

/**
 * Tìm đơn vị hành chính tương ứng với giá trị đã lưu (khi mở chế độ sửa).
 * Ưu tiên khớp chính xác `fullName`/`name` → khớp tên đầy đủ đã mở rộng tiền tố → khớp khóa chuẩn hóa.
 */
export function findMatchedLocation<
  T extends { name: string; fullName?: string; normalizedName: string; canonicalKey: string },
>(items: readonly T[], rawValue: string): T | undefined {
  const trimmed = rawValue.trim()
  if (!trimmed) return undefined

  const exactFull = items.find((item) => (item.fullName ?? item.name) === trimmed)
  if (exactFull) return exactFull

  const exactName = items.find((item) => item.name === trimmed)
  if (exactName) return exactName

  const expanded = expandAdminPrefix(normalizeVietnameseSearch(trimmed))
  if (expanded) {
    const byNormalized = items.find((item) => item.normalizedName === expanded)
    if (byNormalized) return byNormalized
  }

  const key = canonicalLocationKey(trimmed)
  if (key) {
    return items.find((item) => item.canonicalKey === key)
  }
  return undefined
}

/** Ghép địa chỉ hiển thị gọn sạch, bỏ qua `district` rỗng đối với địa chỉ 2 cấp. */
export function formatAddressLine(addr: {
  line?: string | null
  ward?: string | null
  district?: string | null
  province?: string | null
}): string {
  return [addr.line, addr.ward, addr.district, addr.province]
    .map((part) => part?.trim())
    .filter((part): part is string => Boolean(part))
    .join(', ')
}
