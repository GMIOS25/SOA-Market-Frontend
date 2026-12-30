import type { LucideIcon } from 'lucide-react'
import {
  Baby,
  Bike,
  BookOpen,
  Briefcase,
  Camera,
  Car,
  Coffee,
  Cpu,
  Dumbbell,
  Flower2,
  Footprints,
  Gamepad2,
  Gem,
  Gift,
  Hammer,
  Headphones,
  HeartPulse,
  Home,
  Keyboard,
  Lamp,
  Laptop,
  LayoutGrid,
  Monitor,
  MonitorSmartphone,
  Music,
  Package,
  PawPrint,
  Shirt,
  ShoppingBag,
  Smartphone,
  Sofa,
  Sparkles,
  Speaker,
  Tag,
  Tv,
  UtensilsCrossed,
  Watch,
} from 'lucide-react'
import type { Category } from './api'

/**
 * Đầu vào ánh xạ biểu tượng danh mục. Hỗ trợ sẵn `icon` và `slug` (REQ-QOL-005 A1) để khi
 * `SVC-PRD` mở rộng schema `Category`, giao diện ưu tiên giá trị từ API mà không cần sửa UI.
 */
export type CategoryIconInput = Pick<Category, 'name'> & {
  icon?: string | null
  slug?: string | null
}

export type CategoryIconKey =
  | 'fashion'
  | 'baby'
  | 'books'
  | 'sports'
  | 'gaming'
  | 'tv'
  | 'electronics'
  | 'phones'
  | 'laptops'
  | 'audio'
  | 'speakers'
  | 'peripherals'
  | 'cameras'
  | 'monitors'
  | 'components'
  | 'beauty'
  | 'health'
  | 'lighting'
  | 'home'
  | 'furniture'
  | 'beverages'
  | 'food'
  | 'footwear'
  | 'bags'
  | 'watches'
  | 'jewelry'
  | 'bikes'
  | 'automotive'
  | 'pets'
  | 'tools'
  | 'music'
  | 'gifts'
  | 'garden'
  | 'office'
  | 'package'
  | 'tag'
  | 'layout-grid'
  | 'fallback'

export type CategoryIconMatch = {
  icon: LucideIcon
  key: CategoryIconKey
  isFallback: boolean
}

type IconEntry = {
  icon: LucideIcon
  key: CategoryIconKey
}

type KeywordRule = IconEntry & {
  keywords: readonly string[]
}

/** Biểu tượng mặc định khi danh mục chưa có trong bảng ánh xạ (REQ-QOL-005 E1). */
export const FALLBACK_CATEGORY_ICON: LucideIcon = LayoutGrid

/** Chuẩn hóa khóa icon từ API (chấp nhận PascalCase, kebab-case, snake_case). */
function normalizeIconKey(value: string): string {
  return value.trim().toLowerCase().replace(/[^a-z0-9]/g, '')
}

/** Chuẩn hóa tên/slug tiếng Việt: chuyển `đ`/`Đ` trước khi tách dấu tổ hợp NFD. */
function normalizeText(value: string): string {
  return value
    .replace(/[đĐ]/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

const ICONS = {
  fashion: { icon: Shirt, key: 'fashion' },
  baby: { icon: Baby, key: 'baby' },
  books: { icon: BookOpen, key: 'books' },
  sports: { icon: Dumbbell, key: 'sports' },
  gaming: { icon: Gamepad2, key: 'gaming' },
  tv: { icon: Tv, key: 'tv' },
  electronics: { icon: MonitorSmartphone, key: 'electronics' },
  phones: { icon: Smartphone, key: 'phones' },
  laptops: { icon: Laptop, key: 'laptops' },
  audio: { icon: Headphones, key: 'audio' },
  speakers: { icon: Speaker, key: 'speakers' },
  peripherals: { icon: Keyboard, key: 'peripherals' },
  cameras: { icon: Camera, key: 'cameras' },
  monitors: { icon: Monitor, key: 'monitors' },
  components: { icon: Cpu, key: 'components' },
  beauty: { icon: Sparkles, key: 'beauty' },
  health: { icon: HeartPulse, key: 'health' },
  lighting: { icon: Lamp, key: 'lighting' },
  home: { icon: Home, key: 'home' },
  furniture: { icon: Sofa, key: 'furniture' },
  beverages: { icon: Coffee, key: 'beverages' },
  food: { icon: UtensilsCrossed, key: 'food' },
  footwear: { icon: Footprints, key: 'footwear' },
  bags: { icon: ShoppingBag, key: 'bags' },
  watches: { icon: Watch, key: 'watches' },
  jewelry: { icon: Gem, key: 'jewelry' },
  bikes: { icon: Bike, key: 'bikes' },
  automotive: { icon: Car, key: 'automotive' },
  pets: { icon: PawPrint, key: 'pets' },
  tools: { icon: Hammer, key: 'tools' },
  music: { icon: Music, key: 'music' },
  gifts: { icon: Gift, key: 'gifts' },
  garden: { icon: Flower2, key: 'garden' },
  office: { icon: Briefcase, key: 'office' },
  package: { icon: Package, key: 'package' },
  tag: { icon: Tag, key: 'tag' },
  layoutGrid: { icon: LayoutGrid, key: 'layout-grid' },
} as const satisfies Record<string, IconEntry>

/** Ánh xạ tên icon từ API: gồm khóa ngữ nghĩa lẫn tên component Lucide đã chuẩn hóa. */
const API_ICON_MAP: Record<string, IconEntry> = {
  fashion: ICONS.fashion,
  shirt: ICONS.fashion,
  baby: ICONS.baby,
  books: ICONS.books,
  bookopen: ICONS.books,
  sports: ICONS.sports,
  dumbbell: ICONS.sports,
  gaming: ICONS.gaming,
  gamepad2: ICONS.gaming,
  tv: ICONS.tv,
  electronics: ICONS.electronics,
  monitorsmartphone: ICONS.electronics,
  phones: ICONS.phones,
  smartphone: ICONS.phones,
  laptops: ICONS.laptops,
  laptop: ICONS.laptops,
  audio: ICONS.audio,
  headphones: ICONS.audio,
  speakers: ICONS.speakers,
  speaker: ICONS.speakers,
  peripherals: ICONS.peripherals,
  keyboard: ICONS.peripherals,
  cameras: ICONS.cameras,
  camera: ICONS.cameras,
  monitors: ICONS.monitors,
  monitor: ICONS.monitors,
  components: ICONS.components,
  cpu: ICONS.components,
  beauty: ICONS.beauty,
  sparkles: ICONS.beauty,
  health: ICONS.health,
  heartpulse: ICONS.health,
  lighting: ICONS.lighting,
  lamp: ICONS.lighting,
  home: ICONS.home,
  furniture: ICONS.furniture,
  sofa: ICONS.furniture,
  beverages: ICONS.beverages,
  coffee: ICONS.beverages,
  food: ICONS.food,
  utensilscrossed: ICONS.food,
  footwear: ICONS.footwear,
  footprints: ICONS.footwear,
  bags: ICONS.bags,
  shoppingbag: ICONS.bags,
  watches: ICONS.watches,
  watch: ICONS.watches,
  jewelry: ICONS.jewelry,
  gem: ICONS.jewelry,
  bikes: ICONS.bikes,
  bike: ICONS.bikes,
  automotive: ICONS.automotive,
  car: ICONS.automotive,
  pets: ICONS.pets,
  pawprint: ICONS.pets,
  tools: ICONS.tools,
  hammer: ICONS.tools,
  music: ICONS.music,
  gifts: ICONS.gifts,
  gift: ICONS.gifts,
  garden: ICONS.garden,
  flower2: ICONS.garden,
  office: ICONS.office,
  briefcase: ICONS.office,
  package: ICONS.package,
  tag: ICONS.tag,
  layoutgrid: ICONS.layoutGrid,
}

/**
 * Bảng quy tắc từ khóa có thứ tự (ưu tiên ngành rộng / ít nhập nhằng trước để tránh trùng lặp chéo).
 * Tránh các từ đơn dễ va chạm khi bỏ dấu tiếng Việt (như `tra`, `nhan`, `dep`, `ao`).
 */
const KEYWORD_RULES: readonly KeywordRule[] = [
  {
    ...ICONS.fashion,
    keywords: ['thoi trang', 'quan ao', 'ao thun', 'ao khoac', 'ao so mi', 'hoodie', 'vay dam', 'may mac', 'fashion', 'clothing', 'apparel'],
  },
  {
    ...ICONS.baby,
    keywords: ['me be', 'me va be', 'do choi', 'tre em', 'so sinh', 'cho be', 'nuoi tre', 'baby', 'kids', 'toy', 'toys', 'mom'],
  },
  {
    ...ICONS.books,
    keywords: ['sach', 'van phong pham', 'hoc tap', 'nha sach', 'truyen', 'book', 'books', 'stationery'],
  },
  {
    ...ICONS.sports,
    keywords: ['the thao', 'gym', 'fitness', 'da ngoai', 'cam trai', 'sport', 'sports', 'outdoor', 'camping'],
  },
  { ...ICONS.gaming, keywords: ['gaming', 'game', 'tro choi'] },
  { ...ICONS.tv, keywords: ['tivi', 'tv', 'dien may', 'tu lanh', 'may giat'] },
  {
    ...ICONS.electronics,
    keywords: ['cong nghe', 'dien tu', 'electronics', 'tech', 'technology', 'thiet bi so'],
  },
  { ...ICONS.phones, keywords: ['dien thoai', 'smartphone', 'mobile', 'di dong'] },
  { ...ICONS.laptops, keywords: ['laptop', 'may tinh', 'pc'] },
  { ...ICONS.audio, keywords: ['tai nghe', 'am thanh', 'headphone', 'headphones', 'audio'] },
  { ...ICONS.speakers, keywords: ['loa', 'speaker', 'speakers'] },
  { ...ICONS.peripherals, keywords: ['ban phim', 'chuot', 'keyboard', 'mouse'] },
  { ...ICONS.cameras, keywords: ['may anh', 'camera', 'quay phim'] },
  { ...ICONS.monitors, keywords: ['man hinh', 'monitor', 'monitors'] },
  { ...ICONS.components, keywords: ['linh kien', 'chip', 'cpu', 'phu kien sac', 'sac cap'] },
  {
    ...ICONS.beauty,
    keywords: [
      'lam dep',
      'sac dep',
      'my pham',
      'cham soc da',
      'trang diem',
      'nuoc hoa',
      'cham soc ca nhan',
      'cham soc toc',
      'skincare',
      'makeup',
      'beauty',
      'cosmetic',
      'cosmetics',
    ],
  },
  {
    ...ICONS.health,
    keywords: ['suc khoe', 'y te', 'duoc pham', 'nha thuoc', 'thuc pham chuc nang', 'vitamin', 'health', 'healthcare', 'pharmacy', 'medical'],
  },
  { ...ICONS.lighting, keywords: ['den ban', 'den ngu', 'chieu sang', 'lighting', 'lamp'] },
  {
    ...ICONS.home,
    keywords: ['gia dung', 'nha cua', 'doi song', 'do gia dung', 'nha bep', 'bep', 'cham soc nha cua', 'home', 'living', 'household', 'kitchen', 'appliances'],
  },
  { ...ICONS.furniture, keywords: ['noi that', 'sofa', 'ban ghe', 'decor', 'trang tri', 'furniture'] },
  {
    ...ICONS.beverages,
    keywords: ['do uong', 'ca phe', 'tra sua', 'tra xanh', 'tra dao', 'binh giu nhiet', 'ly coc', 'coffee', 'tea', 'beverage', 'beverages'],
  },
  {
    ...ICONS.food,
    keywords: ['am thuc', 'thuc pham', 'do an', 'bach hoa', 'nong san', 'trai cay', 'dac san', 'do kho', 'banh keo', 'food', 'grocery', 'groceries', 'snack', 'snacks'],
  },
  { ...ICONS.footwear, keywords: ['giay dep', 'giay', 'sneaker', 'sandal', 'shoes', 'footwear'] },
  { ...ICONS.bags, keywords: ['tui xach', 'balo', 'ba lo', 'vi da', 'vali', 'hanh ly', 'bag', 'bags', 'backpack', 'luggage'] },
  { ...ICONS.watches, keywords: ['dong ho', 'watch', 'watches', 'smartwatch'] },
  {
    ...ICONS.jewelry,
    keywords: ['trang suc', 'day chuyen', 'vong tay', 'bong tai', 'kinh mat', 'phu kien', 'jewelry', 'jewellery', 'accessories', 'accessory'],
  },
  { ...ICONS.bikes, keywords: ['xe dap', 'bike', 'bicycle', 'cycling'] },
  { ...ICONS.automotive, keywords: ['o to', 'oto', 'xe may', 'phu tung', 'xe co', 'automotive', 'car', 'cars', 'motorcycle', 'motor'] },
  { ...ICONS.pets, keywords: ['thu cung', 'cho meo', 'pet', 'pets'] },
  { ...ICONS.tools, keywords: ['dung cu', 'sua chua', 'cong cu', 'co khi', 'tools', 'tool', 'hardware', 'diy'] },
  { ...ICONS.music, keywords: ['nhac cu', 'am nhac', 'guitar', 'piano', 'music', 'instrument', 'instruments'] },
  { ...ICONS.gifts, keywords: ['qua tang', 'voucher', 'egift', 'e voucher', 'gift', 'gifts'] },
  { ...ICONS.garden, keywords: ['cay canh', 'san vuon', 'hoa tuoi', 'lam vuon', 'garden', 'plant', 'plants', 'flower', 'flowers'] },
  { ...ICONS.office, keywords: ['van phong', 'cong so', 'office', 'business'] },
]

function matchByKeywords(raw: string): IconEntry | null {
  const normalized = normalizeText(raw)
  if (!normalized) return null
  const padded = ` ${normalized} `
  for (const rule of KEYWORD_RULES) {
    if (rule.keywords.some((kw) => padded.includes(` ${kw} `))) {
      return { icon: rule.icon, key: rule.key }
    }
  }
  return null
}

/**
 * Xác định biểu tượng vector minh họa cho một danh mục:
 * 1. Ưu tiên trường `icon` từ API (REQ-QOL-005 A1) nếu hợp lệ.
 * 2. Tiếp đến đối chiếu theo `slug` (khóa trực tiếp hoặc từ khóa).
 * 3. Đối chiếu theo `name` tiếng Việt/tiếng Anh (khớp nguyên từ/cụm từ).
 * 4. Rơi về `FALLBACK_CATEGORY_ICON` (`LayoutGrid`) để không bao giờ để trống (E1).
 */
export function resolveCategoryIcon(category: CategoryIconInput): CategoryIconMatch {
  if (category.icon) {
    const apiEntry = API_ICON_MAP[normalizeIconKey(category.icon)]
    if (apiEntry) return { ...apiEntry, isFallback: false }
  }

  if (category.slug) {
    const directSlugEntry = API_ICON_MAP[normalizeIconKey(category.slug)]
    if (directSlugEntry) return { ...directSlugEntry, isFallback: false }
    const slugKeywordEntry = matchByKeywords(category.slug)
    if (slugKeywordEntry) return { ...slugKeywordEntry, isFallback: false }
  }

  const nameEntry = matchByKeywords(category.name)
  if (nameEntry) return { ...nameEntry, isFallback: false }

  return { icon: FALLBACK_CATEGORY_ICON, key: 'fallback', isFallback: true }
}

/** Danh sách biểu tượng để chọn trong form Quản lý danh mục (/admin/categories, REQ-QOL-018). */
export const CATEGORY_ICON_OPTIONS: readonly IconEntry[] = Object.values(ICONS)

/** Tự sinh slug tiếng Việt thân thiện URL từ tên danh mục (khớp quy tắc backend SVC-PRD). */
export function slugifyCategoryName(value: string): string {
  return value
    .replace(/[đĐ]/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 160)
    .replace(/-+$/g, '')
}
