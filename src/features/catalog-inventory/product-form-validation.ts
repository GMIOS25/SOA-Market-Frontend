import i18n from '@/lib/i18n'
import { formatNumber } from '@/lib/format'

export type ProductFormValues = {
  name: string
  categoryId: string
  variants: ReadonlyArray<{
    variantId?: string
    sku: string
    price: string
    weightGram: string
    initialStock: string
  }>
}

/** Khóa dựng động nên không khớp kiểu khóa liệt kê của i18next. */
const translate = i18n.t as unknown as (key: string, options?: Record<string, unknown>) => string

/** Giới hạn khớp với trình kiểm tra dữ liệu của SVC-PRD. */
const SKU_MAX_LENGTH = 64
const WEIGHT_GRAM_MIN = 10
const WEIGHT_GRAM_MAX = 50_000

function isWholeNumber(text: string): boolean {
  return /^\d+$/.test(text.trim())
}

function message(key: string, options: Record<string, string> = {}): string {
  return translate(`productForm.errors.${key}`, { ns: 'catalog', ...options })
}

/**
 * Kiểm tra biểu mẫu sản phẩm phía client trước khi gửi: trả về thông điệp tiếng Việt theo đường dẫn
 * trường, khớp các ràng buộc của server để người dùng không bao giờ nhận lỗi 422 cho dữ liệu form đã rõ ràng sai.
 */
export function validateProductForm(values: ProductFormValues): Record<string, string> {
  const errors: Record<string, string> = {}

  if (!values.name.trim()) errors.name = message('nameRequired')
  if (!values.categoryId) errors.categoryId = message('categoryRequired')
  if (values.variants.length === 0) errors.variants = message('variantRequired')

  values.variants.forEach((variant, index) => {
    const field = (name: string) => `variants[${index}].${name}`
    const sku = variant.sku.trim()

    if (!sku) errors[field('sku')] = message('skuRequired')
    else if (sku.length > SKU_MAX_LENGTH) errors[field('sku')] = message('skuTooLong', { max: String(SKU_MAX_LENGTH) })

    if (!isWholeNumber(variant.price) || Number(variant.price) < 1) {
      errors[field('price')] = message('priceInvalid')
    }

    const weight = Number(variant.weightGram)
    if (!isWholeNumber(variant.weightGram) || weight < WEIGHT_GRAM_MIN || weight > WEIGHT_GRAM_MAX) {
      errors[field('weightGram')] = message('weightRange', {
        min: formatNumber(WEIGHT_GRAM_MIN),
        max: formatNumber(WEIGHT_GRAM_MAX),
      })
    }

    // Biến thể đã tồn tại thì tồn kho chỉnh ở màn Kho hàng, không gửi kèm khi lưu sản phẩm.
    if (!variant.variantId && !isWholeNumber(variant.initialStock)) {
      errors[field('initialStock')] = message('stockInvalid')
    }
  })

  return errors
}
