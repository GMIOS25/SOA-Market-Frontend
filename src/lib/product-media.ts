import { env } from '@/lib/env'

export type ProductImageCategoryKey =
  | 'fashion'
  | 'footwear'
  | 'bags'
  | 'electronics'
  | 'phones'
  | 'laptops'
  | 'audio'
  | 'watches'
  | 'home'
  | 'furniture'
  | 'beauty'
  | 'sports'
  | 'books'
  | 'baby'
  | 'food'
  | 'default'

export const DEFAULT_PRODUCT_IMAGES: Record<ProductImageCategoryKey, string> = {
  fashion: '/images/products/fashion.svg',
  footwear: '/images/products/footwear.svg',
  bags: '/images/products/bags.svg',
  electronics: '/images/products/electronics.svg',
  phones: '/images/products/phones.svg',
  laptops: '/images/products/laptops.svg',
  audio: '/images/products/audio.svg',
  watches: '/images/products/watches.svg',
  home: '/images/products/home.svg',
  furniture: '/images/products/furniture.svg',
  beauty: '/images/products/beauty.svg',
  sports: '/images/products/sports.svg',
  books: '/images/products/books.svg',
  baby: '/images/products/baby.svg',
  food: '/images/products/food.svg',
  default: '/images/products/default.svg',
}

export type DefaultProductImageInput = {
  categoryNames?: readonly (string | null | undefined)[]
  productName?: string | null
}

export type DefaultProductImageMatch = {
  key: ProductImageCategoryKey
  src: string
  isFallback: boolean
}

type KeywordRule = {
  key: Exclude<ProductImageCategoryKey, 'default'>
  keywords: readonly string[]
}

/**
 * Alias ngắn chỉ áp dụng khi đối chiếu nguyên tên danh mục (tránh đụng độ khi bỏ dấu
 * trong tên sản phẩm, VD: `siêu tốc` → `toc`, `táo sạch` → `sach`).
 */
const EXACT_CATEGORY_ALIASES: Record<string, Exclude<ProductImageCategoryKey, 'default'>> = {
  ao: 'fashion',
  quan: 'fashion',
  dep: 'footwear',
  bep: 'home',
  toc: 'beauty',
  sach: 'books',
}

/**
 * Bảng quy tắc từ khóa có thứ tự (cụ thể trước, tổng quát sau) để ánh xạ danh mục/tên sản phẩm
 * sang ảnh mặc định tương ứng.
 */
const KEYWORD_RULES: readonly KeywordRule[] = [
  {
    key: 'baby',
    keywords: [
      'me be',
      'me va be',
      'do choi',
      'cho be',
      'nuoi tre',
      'so sinh',
      'tre em',
      'bim',
      'ta bim',
      'sua bot',
      'binh sua',
      'xe day em be',
      'ghe an dam',
      'num ti',
      'banh an dam',
      'chao an lien',
      'hut sua',
      'tiet trung',
      'bup be',
      'xep hinh',
      'baby',
      'toy',
      'toys',
      'kids',
    ],
  },
  {
    key: 'phones',
    keywords: [
      'dien thoai',
      'smartphone',
      'iphone',
      'op lung dien thoai',
      'gia do dien thoai',
      'mobile',
    ],
  },
  {
    key: 'laptops',
    keywords: [
      'laptop',
      'may tinh',
      'macbook',
      'ban phim',
      'chuot khong day',
      'chuot gaming',
      'man hinh',
      'pc',
      'keyboard',
      'monitor',
    ],
  },
  {
    key: 'audio',
    keywords: [
      'tai nghe',
      'loa',
      'am thanh',
      'headphone',
      'headphones',
      'earbuds',
      'airpods',
      'speaker',
      'audio',
    ],
  },
  {
    key: 'watches',
    keywords: ['dong ho', 'vong deo tay thong minh', 'smartwatch', 'watch', 'watches'],
  },
  {
    key: 'electronics',
    keywords: [
      'dien tu',
      'phu kien dien tu',
      'linh kien',
      'cong nghe',
      'cu sac',
      'sac nhanh',
      'sac du phong',
      'cap sac',
      'hub usb',
      'o cam',
      'may anh',
      'camera',
      'electronics',
      'tech',
      'charger',
    ],
  },
  {
    key: 'footwear',
    keywords: [
      'giay dep',
      'giay the thao',
      'giay',
      'sneaker',
      'sandal',
      'xang dan',
      'dep xo ngon',
      'dep quai',
      'dep le',
      'dep tong',
      'shoes',
      'footwear',
    ],
  },
  {
    key: 'bags',
    keywords: [
      'tui xach',
      'balo',
      'ba lo',
      'tui deo cheo',
      'tui dung laptop',
      'tui canvas',
      'vi da',
      'vali',
      'bag',
      'bags',
      'backpack',
      'luggage',
    ],
  },
  {
    key: 'furniture',
    keywords: [
      'noi that',
      'tu quan ao',
      'ghe cong thai hoc',
      'ban lam viec',
      'giuong',
      'sofa',
      'ban ghe',
      'ke sach',
      'den hoc',
      'den ban',
      'den ngu',
      'decor',
      'trang tri',
      'furniture',
    ],
  },
  {
    key: 'sports',
    keywords: [
      'the thao',
      'quan ao the thao',
      'ao chay bo',
      'ao gym',
      'ao bong da',
      'quan boi',
      'do boi',
      'dung cu tap',
      'ta tay',
      'day khang luc',
      'tham tap yoga',
      'tham yoga',
      'xa don',
      'may chay bo',
      'day nhay',
      'du lich cam trai',
      'leu cam trai',
      'tui ngu',
      'cam trai',
      'tham picnic',
      'xe dap',
      'gym',
      'fitness',
      'sport',
      'sports',
      'camping',
      'outdoor',
    ],
  },
  {
    key: 'home',
    keywords: [
      'gia dung',
      'do gia dung',
      'nha bep',
      'cham soc nha cua',
      'noi chien',
      'binh dun',
      'noi com',
      'lo vi song',
      'may xay',
      'bo noi',
      'may ep cham',
      'may hut bui',
      'may giat',
      'tu lanh',
      'dieu hoa',
      'quat dien',
      'may loc khong khi',
      'ban ui',
      'choi lau nha',
      'nuoc rua chen',
      'nuoc giat',
      'binh giu nhiet',
      'ly su',
      'coc su',
      'thung rac',
      'moc treo',
      'khan lau',
      'binh phun suong',
      'home',
      'kitchen',
      'household',
      'appliance',
    ],
  },
  {
    key: 'beauty',
    keywords: [
      'lam dep',
      'sac dep',
      'my pham',
      'cham soc da',
      'trang diem',
      'nuoc hoa',
      'cham soc toc',
      'sua rua mat',
      'kem chong nang',
      'serum',
      'kem duong',
      'mat na',
      'toner',
      'tri mun',
      'son moi',
      'phan phu',
      'chi ke may',
      'mascara',
      'phan mat',
      'kem nen',
      'che khuyet diem',
      'dau goi',
      'dau xa',
      'kem u toc',
      'nhuom toc',
      'may say toc',
      'duong toc',
      'gel vuot toc',
      'tinh dau thom',
      'xit thom',
      'suc khoe',
      'duoc pham',
      'vitamin',
      'skincare',
      'makeup',
      'beauty',
      'cosmetic',
      'perfume',
    ],
  },
  {
    key: 'books',
    keywords: [
      'van phong pham',
      'dung cu hoc tap',
      'qua tang',
      'nha sach',
      'tieu thuyet',
      'sach ky nang',
      'sach kinh te',
      'truyen tranh',
      'sach thieu nhi',
      'sach nau an',
      'tu truyen',
      'so tay',
      'so ghi chep',
      'but bi',
      'but chi',
      'but muc',
      'but long',
      'dap ghim',
      'kep giay',
      'bang ve',
      'compa',
      'thuoc ke',
      'hop but',
      'mau nuoc',
      'hop qua',
      'thiep chuc mung',
      'gau bong',
      'khung anh',
      'nen thom',
      'moc khoa',
      'book',
      'books',
      'stationery',
      'gift',
      'gifts',
    ],
  },
  {
    key: 'food',
    keywords: [
      'am thuc',
      'thuc pham',
      'do uong',
      'do kho',
      'trai cay',
      'dac san',
      'ca phe',
      'tra sua',
      'tra hoa',
      'tra xanh',
      'tra shan tuyet',
      'nuoc ep',
      'sua hat',
      'nuoc khoang',
      'cacao',
      'gao',
      'hat dinh duong',
      'banh quy',
      'banh dau xanh',
      'keo dua',
      'keo',
      'mi an lien',
      'nuoc mam',
      'tuong ot',
      'cha bong',
      'mat ong',
      'hat tieu',
      'tao',
      'nho',
      'xoai',
      'sau rieng',
      'dua hau',
      'chuoi',
      'dau tay',
      'oi',
      'che',
      'food',
      'beverage',
      'coffee',
      'tea',
      'fruit',
      'snack',
    ],
  },
  {
    key: 'fashion',
    keywords: [
      'thoi trang',
      'quan ao',
      'ao thun',
      'ao khoac',
      'ao so mi',
      'ao len',
      'ao phao',
      'ao chong nang',
      'ao hoodie',
      'ao dai',
      'quan jean',
      'quan kaki',
      'quan short',
      'quan tay',
      'quan jogger',
      'quan vai',
      'quan ong rong',
      'vay',
      'dam',
      'that lung',
      'mu luoi trai',
      'non bucket',
      'khan choang',
      'gang tay',
      'mat kinh',
      'kinh mat',
      'vo',
      'fashion',
      'clothing',
      'apparel',
      'shirt',
      'pants',
      'dress',
    ],
  },
]

function normalizeText(value: string): string {
  return value
    .replace(/[đĐ]/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

function matchByKeywords(normalized: string): Exclude<ProductImageCategoryKey, 'default'> | null {
  if (!normalized) return null
  const padded = ` ${normalized} `
  for (const rule of KEYWORD_RULES) {
    if (rule.keywords.some((kw) => padded.includes(` ${kw} `))) {
      return rule.key
    }
  }
  return null
}

/**
 * `imageRef` trong hợp đồng là object key (VD `products/<shopId>/<uuid>.jpg` trong bucket công khai
 * `public-products`), không phải URL. Bucket cho tải nặc danh nên chỉ cần ghép với nguồn ảnh công khai.
 * Trả về `undefined` khi không có ảnh hoặc chưa cấu hình nguồn ảnh để UI hiển thị ảnh mặc định theo loại.
 */
export function productImageUrl(imageRef?: string | null): string | undefined {
  const ref = imageRef?.trim()
  if (!ref) return undefined
  if (/^(https?:\/\/|data:|blob:|\/images\/)/i.test(ref)) return ref
  const base = (env.mediaBaseUrl ?? '').replace(/\/+$/, '')
  if (!base) return undefined
  return `${base}/${ref.replace(/^\/+/, '')}`
}

/**
 * Chọn ảnh mặc định theo loại sản phẩm:
 * 1. Đối chiếu danh sách `categoryNames` theo thứ tự ưu tiên (thường lá trước, gốc sau).
 * 2. Nếu chưa khớp, đối chiếu `productName` bằng các từ khóa không nhập nhằng.
 * 3. Rơi về ảnh `default.svg` nếu không xác định được loại.
 */
export function resolveDefaultProductImage(input?: DefaultProductImageInput): DefaultProductImageMatch {
  for (const rawCategory of input?.categoryNames ?? []) {
    if (!rawCategory) continue
    const normalized = normalizeText(rawCategory)
    if (!normalized) continue
    const exactAlias = EXACT_CATEGORY_ALIASES[normalized]
    if (exactAlias) {
      return { key: exactAlias, src: DEFAULT_PRODUCT_IMAGES[exactAlias], isFallback: false }
    }
    const matched = matchByKeywords(normalized)
    if (matched) {
      return { key: matched, src: DEFAULT_PRODUCT_IMAGES[matched], isFallback: false }
    }
  }

  if (input?.productName) {
    const normalizedName = normalizeText(input.productName)
    const matched = matchByKeywords(normalizedName)
    if (matched) {
      return { key: matched, src: DEFAULT_PRODUCT_IMAGES[matched], isFallback: false }
    }
  }

  return { key: 'default', src: DEFAULT_PRODUCT_IMAGES.default, isFallback: true }
}
