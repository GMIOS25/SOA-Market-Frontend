// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import '@/lib/i18n'
import { TooltipProvider } from '@/components/ui/tooltip'
import { apiGetOrder, type BuyerOrderDetailView } from '@/features/cart-checkout-order/api'
import { confirmVnPayReturn, getPayment, retryOrderPayment } from './api'
import { CheckoutResultPage } from './CheckoutResultPage'

vi.mock('@/features/cart-checkout-order/api', () => ({ apiGetOrder: vi.fn() }))
vi.mock('./api', () => ({ confirmVnPayReturn: vi.fn(), getPayment: vi.fn(), retryOrderPayment: vi.fn(), httpUrl: vi.fn() }))

const orderId = '11111111-1111-4111-8111-111111111111'
const paymentId = '22222222-2222-4222-8222-222222222222'

function order(overrides: Partial<BuyerOrderDetailView> = {}) {
  return {
    orderId, orderCode: 'ORD-20261124-01', status: 'PENDING_PAYMENT',
    paymentDueAt: new Date(Date.now() + 60_000).toISOString(), createdAt: new Date().toISOString(),
    grandTotal: 150_000,
    payment: { paymentId, status: 'FAILED', gateway: 'MOCK_PAY' },
    sellerOrders: [{ sellerOrderId: 'package1', sellerOrderCode: 'SO-01', status: 'AWAITING_CONFIRMATION' }],
    history: [],
    ...overrides,
  } as BuyerOrderDetailView
}

function mount(search = `?orderId=${orderId}`) {
  const query = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  vi.mocked(getPayment).mockResolvedValue({ needsManualReview: false } as Awaited<ReturnType<typeof getPayment>>)
  render(
    <QueryClientProvider client={query}>
      <MemoryRouter initialEntries={[`/checkout/result${search}`]}>
        <TooltipProvider><CheckoutResultPage /></TooltipProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

afterEach(() => { cleanup(); vi.resetAllMocks() })

describe('Checkout payment result', () => {
  it('uses the current order and attempt when retrying and refreshes if already captured', async () => {
    vi.mocked(apiGetOrder).mockResolvedValueOnce(order()).mockResolvedValue(order({ status: 'PAID' }))
    vi.mocked(retryOrderPayment).mockResolvedValue({ status: 'SUCCEEDED' } as Awaited<ReturnType<typeof retryOrderPayment>>)
    mount()
    fireEvent.click(await screen.findByRole('button', { name: 'Thanh toán lại ngay' }))
    await waitFor(() => expect(retryOrderPayment).toHaveBeenCalledWith(orderId, paymentId))
    expect(await screen.findByRole('heading', { name: 'Thanh toán thành công' })).toBeTruthy()
    expect(screen.getByText('SO-01')).toBeTruthy()
  })

  it('shows the late-payment refund and hides retry after cancellation', async () => {
    vi.mocked(apiGetOrder).mockResolvedValue(order({
      status: 'CANCELLED',
      history: [{ cause: 'LATE_PAYMENT_REJECTED' }] as BuyerOrderDetailView['history'],
    }))
    mount()
    expect(await screen.findByText(/tự động khởi tạo hoàn 100%/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Thanh toán lại ngay' })).toBeNull()
  })

  it('ignores gateway parameters without an order identifier', () => {
    mount('?vnp_ResponseCode=00')
    expect(screen.getByText(/thiếu mã đơn hàng hợp lệ/)).toBeTruthy()
    expect(apiGetOrder).not.toHaveBeenCalled()
    expect(confirmVnPayReturn).not.toHaveBeenCalled()
  })

  it('forwards signed VNPay return parameters to the payment webhook before loading the order', async () => {
    vi.mocked(confirmVnPayReturn).mockResolvedValue({ RspCode: '00', Message: 'Confirm success' })
    vi.mocked(apiGetOrder).mockResolvedValue(
      order({ status: 'PAID', payment: { paymentId, status: 'SUCCEEDED', gateway: 'VNPAY' } as BuyerOrderDetailView['payment'] }),
    )
    const signedSearch = `?orderId=${orderId}&vnp_TxnRef=abc123&vnp_ResponseCode=00&vnp_TransactionStatus=00&vnp_SecureHash=deadbeef`
    mount(signedSearch)
    await waitFor(() => expect(confirmVnPayReturn).toHaveBeenCalledWith(signedSearch, expect.any(AbortSignal)))
    expect(await screen.findByRole('heading', { name: 'Thanh toán thành công' })).toBeTruthy()
  })

  it('displays formatted VNPay bank/card, Continue Shopping link, and visible copy confirmation (REQ-QOL-012)', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })

    vi.mocked(confirmVnPayReturn).mockResolvedValue({ RspCode: '00', Message: 'Confirm success' })
    vi.mocked(apiGetOrder).mockResolvedValue(
      order({ status: 'PAID', payment: { paymentId, status: 'SUCCEEDED', gateway: 'VNPAY' } as BuyerOrderDetailView['payment'] }),
    )
    const search = `?orderId=${orderId}&vnp_TxnRef=abc123&vnp_BankCode=NCB&vnp_CardType=ATM&vnp_SecureHash=deadbeef`
    mount(search)

    expect(await screen.findByRole('heading', { name: 'Thanh toán thành công' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Tiếp tục mua sắm' }).getAttribute('href')).toBe('/products')

    fireEvent.click(screen.getByRole('button', { name: /Chi tiết giao dịch/ }))
    expect(await screen.findByText('VNPay · NCB (ATM)')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: /Sao chép/ }))
    expect((await screen.findAllByText('Đã sao chép')).length).toBeGreaterThanOrEqual(1)
    expect(writeText).toHaveBeenCalledWith('ORD-20261124-01')
  })
})
