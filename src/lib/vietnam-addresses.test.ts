// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/env', () => ({
  env: {
    apiBaseUrl: 'http://api.test',
    demoMode: false,
  },
}))

import {
  apiListProvinces,
  apiListWardsByProvince,
  canonicalLocationKey,
  filterLocationOptions,
  findMatchedLocation,
  formatAddressLine,
  normalizeVietnameseSearch,
  toLocationProvince,
  toLocationWard,
} from './vietnam-addresses'

const SAMPLE_PROVINCES = [
  { code: '30', name: 'Hồ Chí Minh', fullName: 'Thành phố Hồ Chí Minh', slug: 'ho-chi-minh', type: 'city', isCentral: true },
  { code: '01', name: 'Hà Nội', fullName: 'Thành phố Hà Nội', slug: 'ha-noi', type: 'city', isCentral: true },
  { code: '12', name: 'Đà Nẵng', fullName: 'Thành phố Đà Nẵng', slug: 'da-nang', type: 'city', isCentral: true },
  { code: '04', name: 'Huế', fullName: 'Thành phố Huế', slug: 'hue', type: 'city', isCentral: true },
]

const SAMPLE_HCM_WARDS = [
  {
    code: '00002',
    provinceCode: '30',
    name: 'Dĩ An',
    fullName: 'Phường Dĩ An',
    displayFullName: 'Phường Dĩ An, Thành phố Hồ Chí Minh',
    slug: 'di-an',
    type: 'ward',
  },
  {
    code: '00077',
    provinceCode: '30',
    name: 'Thủ Đức',
    fullName: 'Phường Thủ Đức',
    displayFullName: 'Phường Thủ Đức, Thành phố Hồ Chí Minh',
    slug: 'thu-duc',
    type: 'ward',
  },
]

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('vietnam-addresses API & 2-tier helpers', () => {
  it('fetches provinces and wards from /v1/locations endpoints and maps search metadata', async () => {
    const requestedPaths: string[] = []
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const req = input as Request
      const path = new URL(req.url, 'http://localhost').pathname
      requestedPaths.push(path)
      if (path === '/v1/locations/provinces') {
        return jsonResponse({ data: SAMPLE_PROVINCES })
      }
      if (path === '/v1/locations/provinces/30/wards') {
        return jsonResponse({ data: SAMPLE_HCM_WARDS })
      }
      return jsonResponse({ code: 'NOT_FOUND', message: 'Not found' }, 404)
    })

    const provinces = await apiListProvinces()
    expect(provinces).toHaveLength(4)
    expect(provinces[0]?.fullName).toBe('Thành phố Hồ Chí Minh')
    expect(provinces[0]?.canonicalKey).toBe('hochiminh')

    const wards = await apiListWardsByProvince('30')
    expect(wards).toHaveLength(2)
    expect(wards[0]?.fullName).toBe('Phường Dĩ An')
    expect(requestedPaths).toEqual(['/v1/locations/provinces', '/v1/locations/provinces/30/wards'])
  })

  it('supports diacritic-insensitive and alias search queries', () => {
    const provinces = SAMPLE_PROVINCES.map(toLocationProvince)
    const wards = SAMPLE_HCM_WARDS.map(toLocationWard)

    expect(normalizeVietnameseSearch('  Đà Nẵng — TP.  ')).toBe('da nang tp')

    for (const q of ['ho chi minh', 'HO CHI MINH', 'hcm']) {
      expect(filterLocationOptions(provinces, q)[0]?.fullName).toBe('Thành phố Hồ Chí Minh')
    }
    expect(filterLocationOptions(provinces, 'da nang')[0]?.fullName).toBe('Thành phố Đà Nẵng')
    expect(filterLocationOptions(provinces, 'đà nẵng')[0]?.fullName).toBe('Thành phố Đà Nẵng')
    expect(filterLocationOptions(wards, 'di an')[0]?.fullName).toBe('Phường Dĩ An')
    expect(filterLocationOptions(wards, 'thu duc')[0]?.fullName).toBe('Phường Thủ Đức')
  })

  it('matches legacy abbreviations and formats 2-tier and 3-tier addresses cleanly', () => {
    const provinces = SAMPLE_PROVINCES.map(toLocationProvince)

    expect(canonicalLocationKey('TP. Hồ Chí Minh')).toBe('hochiminh')
    expect(canonicalLocationKey('TP.HCM')).toBe('hochiminh')
    expect(canonicalLocationKey('Hà Nội')).toBe('hanoi')
    expect(canonicalLocationKey('Thừa Thiên Huế')).toBe('thuathienhue')

    expect(findMatchedLocation(provinces, 'TP. Hồ Chí Minh')?.code).toBe('30')
    expect(findMatchedLocation(provinces, 'TP.HCM')?.code).toBe('30')
    expect(findMatchedLocation(provinces, 'Hà Nội')?.code).toBe('01')
    expect(findMatchedLocation(provinces, 'Thừa Thiên Huế')?.code).toBe('04')

    expect(
      formatAddressLine({
        line: '123 Lê Lợi',
        ward: 'Phường Dĩ An',
        district: '',
        province: 'Thành phố Hồ Chí Minh',
      }),
    ).toBe('123 Lê Lợi, Phường Dĩ An, Thành phố Hồ Chí Minh')

    expect(
      formatAddressLine({
        line: '123 Lê Lợi',
        ward: 'Phường Bến Thành',
        district: 'Quận 1',
        province: 'TP. Hồ Chí Minh',
      }),
    ).toBe('123 Lê Lợi, Phường Bến Thành, Quận 1, TP. Hồ Chí Minh')
  })
})
