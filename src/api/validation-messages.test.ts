import { describe, expect, it } from 'vitest'
import { toApiError } from './errors'
import { describeFieldReason } from './validation-messages'

describe('describeFieldReason (BUG-007)', () => {
  it('translates the English reasons of the validator into Vietnamese', () => {
    expect(describeFieldReason('expected length >= 1')).toBe('Vui lòng nhập ít nhất 1 ký tự.')
    expect(describeFieldReason('expected length <= 64')).toBe('Không được vượt quá 64 ký tự.')
    expect(describeFieldReason('expected number >= 1')).toBe('Giá trị phải từ 1 trở lên.')
    expect(describeFieldReason('expected number to be at least 10')).toBe('Giá trị phải từ 10 trở lên.')
    expect(describeFieldReason('expected number <= 50000')).toBe('Giá trị không được vượt quá 50.000.')
    expect(describeFieldReason('expected string to be RFC 4122 uuid')).toBe('Giá trị không hợp lệ, vui lòng chọn lại.')
    expect(describeFieldReason('expected required field to not be blank')).toBe('Vui lòng nhập thông tin này.')
  })

  it('keeps business messages from the backend and hides validator jargon it does not know', () => {
    expect(describeFieldReason('SKU đã tồn tại trong gian hàng.')).toBe('SKU đã tồn tại trong gian hàng.')
    expect(describeFieldReason('expected date to be in the future')).toBe('Giá trị chưa hợp lệ.')
  })
})

describe('toApiError validation handling (BUG-007)', () => {
  it('turns a generic 422 into a Vietnamese summary with Vietnamese field messages', () => {
    const error = toApiError(
      {
        code: 'VALIDATION_ERROR',
        message: 'validation failed',
        details: [
          { field: 'variants[0].sku', reason: 'expected length >= 1' },
          { field: 'categoryId', reason: 'expected string to be RFC 4122 uuid' },
        ],
      },
      new Response(null, { status: 422 }),
    )

    expect(error.message).toBe('Dữ liệu chưa hợp lệ. Vui lòng kiểm tra lại các trường được đánh dấu.')
    expect(error.fieldError('variants[0].sku')).toBe('Vui lòng nhập ít nhất 1 ký tự.')
    expect(error.fieldError('categoryId')).toBe('Giá trị không hợp lệ, vui lòng chọn lại.')
  })

  it('keeps a specific business message on 422 and other statuses', () => {
    const business = toApiError(
      { code: 'INVALID_TRANSITION', message: 'Không thể chuyển trạng thái từ Đã hủy.', details: [{ field: 'status', reason: 'Trạng thái không cho phép.' }] },
      new Response(null, { status: 422 }),
    )
    expect(business.message).toBe('Không thể chuyển trạng thái từ Đã hủy.')
    expect(business.fieldError('status')).toBe('Trạng thái không cho phép.')

    const conflict = toApiError(
      { code: 'VERSION_CONFLICT', message: 'Phiên bản sản phẩm đã thay đổi.' },
      new Response(null, { status: 409 }),
    )
    expect(conflict.message).toBe('Phiên bản sản phẩm đã thay đổi.')
  })
})
