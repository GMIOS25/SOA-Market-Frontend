import { afterEach, describe, expect, it } from 'vitest'
import {
  canonicalLocationKey,
  filterLocationOptions,
  findMatchedLocation,
  loadVietnamAddresses,
  normalizeVietnameseSearch,
  resetVietnamAddressCacheForTests,
} from './vietnam-addresses'

const SVC_SHP_FALLBACK_PROVINCES = new Set([
  'hanoi', 'haiphong', 'quangninh', 'bacninh', 'bacgiang', 'haiduong', 'hungyen',
  'vinhphuc', 'thainguyen', 'phutho', 'namdinh', 'thaibinh', 'hanam', 'ninhbinh',
  'laocai', 'yenbai', 'tuyenquang', 'hagiang', 'caobang', 'backan', 'langson',
  'laichau', 'dienbien', 'sonla', 'hoabinh',
  'danang', 'thanhhoa', 'nghean', 'hatinh', 'quangbinh', 'quangtri', 'thuathienhue',
  'quangnam', 'quangngai', 'binhdinh', 'phuyen', 'khanhhoa', 'ninhthuan', 'binhthuan',
  'kontum', 'gialai', 'daklak', 'daknong', 'lamdong',
  'hochiminh', 'binhduong', 'dongnai', 'bariavungtau', 'tayninh', 'binhphuoc',
  'longan', 'tiengiang', 'bentre', 'travinh', 'vinhlong', 'dongthap', 'angiang',
  'kiengiang', 'cantho', 'haugiang', 'soctrang', 'baclieu', 'camau',
])

afterEach(() => {
  resetVietnamAddressCacheForTests()
})

describe('vietnam-addresses dataset & helpers (REQ-QOL-007)', () => {
  it('loads 63 provinces, 696 districts with >= 1 ward each, and matches svc-shp fallback keys', async () => {
    const provinces = await loadVietnamAddresses()
    expect(provinces).toHaveLength(63)

    let districtCount = 0
    for (const province of provinces) {
      expect(SVC_SHP_FALLBACK_PROVINCES.has(province.canonicalKey)).toBe(true)
      expect(province.districts.length).toBeGreaterThan(0)
      for (const district of province.districts) {
        districtCount += 1
        expect(district.wards.length).toBeGreaterThan(0)
      }
    }
    expect(districtCount).toBe(696)

    // Key demo/seed locations exist in the dataset
    const hcm = findMatchedLocation(provinces, 'Thành phố Hồ Chí Minh')
    expect(hcm).toBeDefined()
    const thuDuc = findMatchedLocation(hcm!.districts, 'TP. Thủ Đức')
    expect(thuDuc?.name).toBe('Thành phố Thủ Đức')
    expect(findMatchedLocation(thuDuc!.wards, 'Phường Linh Chiểu')?.name).toBe('Phường Linh Chiểu')

    const q1 = findMatchedLocation(hcm!.districts, 'Quận 1')
    expect(findMatchedLocation(q1!.wards, 'Phường Bến Nghé')).toBeDefined()
    expect(findMatchedLocation(q1!.wards, 'Phường Bến Thành')).toBeDefined()

    const hn = findMatchedLocation(provinces, 'Hà Nội')
    expect(hn?.name).toBe('Thành phố Hà Nội')
    const cauGiay = findMatchedLocation(hn!.districts, 'Quận Cầu Giấy')
    expect(findMatchedLocation(cauGiay!.wards, 'Phường Dịch Vọng Hậu')).toBeDefined()
    const hoanKiem = findMatchedLocation(hn!.districts, 'Quận Hoàn Kiếm')
    expect(findMatchedLocation(hoanKiem!.wards, 'Phường Tràng Tiền')).toBeDefined()

    const dn = findMatchedLocation(provinces, 'Đà Nẵng')
    expect(dn?.name).toBe('Thành phố Đà Nẵng')
    expect(findMatchedLocation(dn!.districts, 'Quận Hải Châu')).toBeDefined()

    const hue = findMatchedLocation(provinces, 'Thừa Thiên Huế')
    expect(hue?.name).toBe('Thành phố Huế')
  })

  it('supports diacritic-insensitive and alias search queries', async () => {
    const provinces = await loadVietnamAddresses()

    expect(normalizeVietnameseSearch('  Đà Nẵng — TP.  ')).toBe('da nang tp')

    for (const q of ['ho chi minh', 'HO CHI MINH', 'hcm']) {
      const results = filterLocationOptions(provinces, q)
      expect(results[0]?.name).toBe('Thành phố Hồ Chí Minh')
    }

    expect(filterLocationOptions(provinces, 'da nang')[0]?.name).toBe('Thành phố Đà Nẵng')
    expect(filterLocationOptions(provinces, 'đà nẵng')[0]?.name).toBe('Thành phố Đà Nẵng')

    const hcm = findMatchedLocation(provinces, 'TP. Hồ Chí Minh')!
    expect(filterLocationOptions(hcm.districts, 'thu duc')[0]?.name).toBe('Thành phố Thủ Đức')

    const thuDuc = findMatchedLocation(hcm.districts, 'TP. Thủ Đức')!
    expect(filterLocationOptions(thuDuc.wards, 'linh chieu')[0]?.name).toBe('Phường Linh Chiểu')
  })

  it('matches legacy abbreviations and disambiguates duplicate bare names by admin prefix', async () => {
    const provinces = await loadVietnamAddresses()

    expect(canonicalLocationKey('TP. Hồ Chí Minh')).toBe('hochiminh')
    expect(canonicalLocationKey('TP.HCM')).toBe('hochiminh')
    expect(canonicalLocationKey('Hà Nội')).toBe('hanoi')
    expect(canonicalLocationKey('Thừa Thiên Huế')).toBe('thuathienhue')

    expect(findMatchedLocation(provinces, 'TP. Hồ Chí Minh')?.name).toBe('Thành phố Hồ Chí Minh')
    expect(findMatchedLocation(provinces, 'TP.HCM')?.name).toBe('Thành phố Hồ Chí Minh')
    expect(findMatchedLocation(provinces, 'Hà Nội')?.name).toBe('Thành phố Hà Nội')
    expect(findMatchedLocation(provinces, 'Thừa Thiên Huế')?.name).toBe('Thành phố Huế')

    const dongThap = findMatchedLocation(provinces, 'Đồng Tháp')!
    expect(findMatchedLocation(dongThap.districts, 'Thành phố Cao Lãnh')?.name).toBe('Thành phố Cao Lãnh')
    expect(findMatchedLocation(dongThap.districts, 'Huyện Cao Lãnh')?.name).toBe('Huyện Cao Lãnh')
    expect(findMatchedLocation(dongThap.districts, 'TP. Cao Lãnh')?.name).toBe('Thành phố Cao Lãnh')
  })

  it('caches default loader promise and clears cache when a custom loader rejects', async () => {
    const p1 = loadVietnamAddresses()
    const p2 = loadVietnamAddresses()
    expect(p1).toBe(p2)
    const data = await p1
    expect(data).toHaveLength(63)

    let calls = 0
    const flakyLoader = async () => {
      calls += 1
      if (calls === 1) throw new Error('network error')
      return data
    }
    await expect(loadVietnamAddresses(flakyLoader)).rejects.toThrow('network error')
    await expect(loadVietnamAddresses(flakyLoader)).resolves.toHaveLength(63)
    expect(calls).toBe(2)
  })
})
