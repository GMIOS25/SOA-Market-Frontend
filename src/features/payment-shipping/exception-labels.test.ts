import { describe, expect, it } from 'vitest'
import i18n from '@/lib/i18n'
import { entityTypeLabel, exceptionTypeLabel, humanizeExceptionSummary } from './exception-labels'

describe('exception labels (BUG-020)', () => {
  it('names exception types, entity types and their statuses in Vietnamese', () => {
    expect(exceptionTypeLabel('STUCK_ORDER')).toBe('Đơn kẹt')
    expect(exceptionTypeLabel('RECONCILIATION_DIFF')).toBe('Lệch đối soát')
    expect(entityTypeLabel('SellerOrder')).toBe('Gói hàng')
    expect(entityTypeLabel('SellerLedgerEntry')).toBe('Bút toán sổ cái nhà bán')
    expect(i18n.t('status:OPEN')).toBe('Đang mở')
    expect(i18n.t('status:RESOLVED')).toBe('Đã xử lý')
  })

  it('falls back to readable words for codes missing from the dictionary', () => {
    expect(exceptionTypeLabel('NEW_KIND')).toBe('NEW KIND')
    expect(entityTypeLabel('DeliveryNote')).toBe('Delivery Note')
  })

  it('replaces status and parameter codes inside summaries built by the backend', () => {
    expect(
      humanizeExceptionSummary('Đơn ORD-20261224-EBB30E kẹt ở trạng thái PENDING_PAYMENT quá hạn T_PAY (15 phút).'),
    ).toBe('Đơn ORD-20261224-EBB30E kẹt ở trạng thái Chờ thanh toán quá hạn thanh toán (15 phút).')
    expect(humanizeExceptionSummary('Gói đơn SO-1 kẹt ở AWAITING_CONFIRMATION quá hạn T_CONFIRM (48 giờ).')).toBe(
      'Gói đơn SO-1 kẹt ở Chờ nhà bán xác nhận quá hạn xác nhận (48 giờ).',
    )
    expect(humanizeExceptionSummary('Lệch số tiền thanh toán: giao dịch thu 100000 ₫ khác tổng đơn 90000 ₫.')).toBe(
      'Lệch số tiền thanh toán: giao dịch thu 100000 ₫ khác tổng đơn 90000 ₫.',
    )
  })
})
