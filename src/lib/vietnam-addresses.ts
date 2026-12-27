export type RawVietnamAddressTuple = [string, Array<[string, string[]]>]

export type VietnamWard = {
  name: string
  searchText: string
  normalizedName: string
  canonicalKey: string
}

export type VietnamDistrict = {
  name: string
  searchText: string
  normalizedName: string
  canonicalKey: string
  wards: VietnamWard[]
}

export type VietnamProvince = {
  name: string
  searchText: string
  normalizedName: string
  canonicalKey: string
  districts: VietnamDistrict[]
}

export type VietnamAddressLoader = () => Promise<VietnamProvince[]>

const ADMIN_PREFIX_TOKENS: ReadonlyArray<readonly string[]> = [
  ['thanh', 'pho'],
  ['thi', 'xa'],
  ['thi', 'tran'],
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

/** Mở rộng tiền tố viết tắt phổ biến (VD: "tp thu duc" → "thanh pho thu duc"). */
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
 * hỗ trợ đối chiếu dữ liệu địa chỉ cũ hoặc viết tắt (VD: "TP.HCM", "TP. Thủ Đức", "Thừa Thiên Huế").
 */
export function canonicalLocationKey(raw: string): string {
  const normalized = normalizeVietnameseSearch(raw)
  if (!normalized) return ''
  const bare = stripLeadingAdminPrefix(normalized)
  const joined = bare.replace(/\s+/g, '')
  return CANONICAL_ALIASES[joined] ?? joined
}

function buildSearchText(
  normalizedName: string,
  bareName: string,
  canonicalKey: string,
  extraAliases?: readonly string[],
): string {
  const parts = new Set<string>()
  if (normalizedName) {
    parts.add(normalizedName)
    parts.add(normalizedName.replace(/\s+/g, ''))
    if (normalizedName.startsWith('thanh pho ') && bareName) {
      parts.add(`tp ${bareName}`)
    } else if (normalizedName.startsWith('thi xa ') && bareName) {
      parts.add(`tx ${bareName}`)
    } else if (normalizedName.startsWith('thi tran ') && bareName) {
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
  if (extraAliases) {
    for (const alias of extraAliases) {
      if (alias) parts.add(alias)
    }
  }
  return Array.from(parts).join(' ')
}

export function parseVietnamAddressData(raw: RawVietnamAddressTuple[]): VietnamProvince[] {
  return raw.map(([provinceName, rawDistricts]) => {
    const pNorm = normalizeVietnameseSearch(provinceName)
    const pBare = stripLeadingAdminPrefix(pNorm)
    const pKey = canonicalLocationKey(provinceName)
    const pAliases = PROVINCE_SEARCH_ALIASES[pKey]

    const districts: VietnamDistrict[] = rawDistricts.map(([districtName, rawWards]) => {
      const dNorm = normalizeVietnameseSearch(districtName)
      const dBare = stripLeadingAdminPrefix(dNorm)
      const dKey = canonicalLocationKey(districtName)

      const wards: VietnamWard[] = rawWards.map((wardName) => {
        const wNorm = normalizeVietnameseSearch(wardName)
        const wBare = stripLeadingAdminPrefix(wNorm)
        const wKey = canonicalLocationKey(wardName)
        return {
          name: wardName,
          normalizedName: wNorm,
          canonicalKey: wKey,
          searchText: buildSearchText(wNorm, wBare, wKey),
        }
      })

      return {
        name: districtName,
        normalizedName: dNorm,
        canonicalKey: dKey,
        searchText: buildSearchText(dNorm, dBare, dKey),
        wards,
      }
    })

    return {
      name: provinceName,
      normalizedName: pNorm,
      canonicalKey: pKey,
      searchText: buildSearchText(pNorm, pBare, pKey, pAliases),
      districts,
    }
  })
}

function matchRank(
  item: { name: string; searchText: string; normalizedName?: string },
  nq: string,
): number {
  const norm = item.normalizedName ?? normalizeVietnameseSearch(item.name)
  const bare = stripLeadingAdminPrefix(norm)
  if (norm === nq || bare === nq) return 0
  if (norm.startsWith(nq) || bare.startsWith(nq)) return 1
  if (norm.includes(nq) || bare.includes(nq)) return 2
  return 3
}

/** Lọc và xếp hạng danh sách địa điểm theo từ khóa (hỗ trợ tiếng Việt có dấu và không dấu). */
export function filterLocationOptions<
  T extends { name: string; searchText: string; normalizedName?: string },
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
 * Ưu tiên khớp chính xác → khớp tên đầy đủ đã mở rộng tiền tố → khớp khóa chuẩn hóa.
 */
export function findMatchedLocation<
  T extends { name: string; normalizedName: string; canonicalKey: string },
>(items: readonly T[], rawValue: string): T | undefined {
  const trimmed = rawValue.trim()
  if (!trimmed) return undefined

  const exact = items.find((item) => item.name === trimmed)
  if (exact) return exact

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

let cachedPromise: Promise<VietnamProvince[]> | null = null

/** Nạp lười (lazy chunk) bộ dữ liệu địa giới hành chính Việt Nam; xóa cache nếu lỗi để hỗ trợ thử lại. */
export function loadVietnamAddresses(customLoader?: VietnamAddressLoader): Promise<VietnamProvince[]> {
  if (customLoader) {
    return customLoader()
  }
  if (!cachedPromise) {
    cachedPromise = import('@/data/vietnam-addresses.json')
      .then((mod) => parseVietnamAddressData(mod.default as RawVietnamAddressTuple[]))
      .catch((err: unknown) => {
        cachedPromise = null
        throw err
      })
  }
  return cachedPromise
}

export function resetVietnamAddressCacheForTests(): void {
  cachedPromise = null
}
