import { describe, expect, it } from 'vitest'
import '@/lib/i18n'
import { validateProductForm } from './product-form-validation'

const variant = { sku: 'AO-THUN-TRANG-M', price: '120000', weightGram: '200', initialStock: '10' }
const valid = { name: 'Áo thun Cotton Compact', categoryId: '11111111-1111-4111-8111-111111111111', variants: [variant] }

describe('validateProductForm (BUG-007)', () => {
  it('reports each problem of an empty form in Vietnamese', () => {
    expect(validateProductForm({ name: '   ', categoryId: '', variants: [{ ...variant, sku: ' ', price: '' }] })).toEqual({
      name: 'Vui lòng nhập tên sản phẩm.',
      categoryId: 'Vui lòng chọn danh mục lá.',
      'variants[0].sku': 'Vui lòng nhập mã SKU.',
      'variants[0].price': 'Giá bán phải là số nguyên lớn hơn 0.',
    })
  })

  it('mirrors the server limits for SKU, weight and opening stock', () => {
    expect(validateProductForm({ ...valid, variants: [{ ...variant, sku: 'A'.repeat(65) }] })).toEqual({
      'variants[0].sku': 'Mã SKU không được vượt quá 64 ký tự.',
    })
    expect(validateProductForm({ ...valid, variants: [{ ...variant, price: '12.5' }] })).toEqual({
      'variants[0].price': 'Giá bán phải là số nguyên lớn hơn 0.',
    })
    const weightErrors = (weightGram: string) =>
      validateProductForm({ ...valid, variants: [{ ...variant, weightGram }] })
    expect(weightErrors('5')).toEqual({ 'variants[0].weightGram': 'Khối lượng phải từ 10 đến 50.000 gam.' })
    expect(weightErrors('50001')).toEqual({ 'variants[0].weightGram': 'Khối lượng phải từ 10 đến 50.000 gam.' })
    expect(weightErrors('250.5')).toEqual({ 'variants[0].weightGram': 'Khối lượng phải từ 10 đến 50.000 gam.' })
    expect(weightErrors('50000')).toEqual({})
    expect(validateProductForm({ ...valid, variants: [{ ...variant, initialStock: '-1' }] })).toEqual({
      'variants[0].initialStock': 'Tồn kho ban đầu phải là số nguyên từ 0 trở lên.',
    })
  })

  it('accepts a valid form and ignores the opening stock of variants that already exist', () => {
    expect(validateProductForm(valid)).toEqual({})
    expect(
      validateProductForm({ ...valid, variants: [{ ...variant, variantId: 'v-1', initialStock: '' }] }),
    ).toEqual({})
  })

  it('requires at least one variant', () => {
    expect(validateProductForm({ ...valid, variants: [] })).toEqual({ variants: 'Vui lòng thêm ít nhất một biến thể.' })
  })
})
