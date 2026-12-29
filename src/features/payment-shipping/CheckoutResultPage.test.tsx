// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router'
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
        <LocationProbe />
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
    await waitFor(() =>
      expect(screen.getByTestId('location').textContent).toBe(`/checkout/result?orderId=${orderId}`),
    )
  })

  it('strips the gateway callback parameters even when the return cannot be confirmed (BUG-017)', async () => {
    vi.mocked(confirmVnPayReturn).mockRejectedValue(new Error('SVC-PAY unavailable'))
    vi.mocked(apiGetOrder).mockResolvedValue(order())
    mount(`?orderId=${orderId}&vnp_TxnRef=abc123&vnp_ResponseCode=00&vnp_SecureHash=deadbeef`)
    await waitFor(() =>
      expect(screen.getByTestId('location').textContent).toBe(`/checkout/result?orderId=${orderId}`),
    )
    expect(await screen.findByText('SO-01')).toBeTruthy()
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

  it('persists VNPay display metadata via effect once instead of writing sessionStorage on every 1s tick', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    sessionStorage.clear()
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem')
    vi.mocked(confirmVnPayReturn).mockResolvedValue({ RspCode: '00', Message: 'Confirm success' })
    vi.mocked(apiGetOrder).mockResolvedValue(
      order({ status: 'PENDING_PAYMENT', payment: { paymentId, status: 'PENDING', gateway: 'VNPAY' } as BuyerOrderDetailView['payment'] }),
    )

    mount(`?orderId=${orderId}&vnp_TxnRef=abc123&vnp_BankCode=NCB&vnp_CardType=ATM&vnp_SecureHash=deadbeef`)
    await waitFor(() =>
      expect(screen.getByTestId('location').textContent).toBe(`/checkout/result?orderId=${orderId}`),
    )

    const initialMetaWrites = setItemSpy.mock.calls.filter(([k]) => String(k).startsWith('soa-vnpay-meta:')).length
    expect(initialMetaWrites).toBeLessThanOrEqual(1)

    await vi.advanceTimersByTimeAsync(5_000)

    const afterTicksMetaWrites = setItemSpy.mock.calls.filter(([k]) => String(k).startsWith('soa-vnpay-meta:')).length
    expect(afterTicksMetaWrites).toBe(initialMetaWrites)
    vi.useRealTimers()
  })

  it.each(['null', '123', '[]', '{bad-json'])(
    'does not crash when stored VNPay metadata is corrupted (%s)',
    async (corrupted) => {
      sessionStorage.setItem(`soa-vnpay-meta:${orderId}`, corrupted)
      vi.mocked(apiGetOrder).mockResolvedValue(
        order({ status: 'PAID', payment: { paymentId, status: 'SUCCEEDED', gateway: 'VNPAY' } as BuyerOrderDetailView['payment'] }),
      )
      mount()
      expect(await screen.findByRole('heading', { name: 'Thanh toán thành công' })).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: /Chi tiết giao dịch/ }))
      expect(await screen.findByText('VNPay')).toBeTruthy()
      sessionStorage.removeItem(`soa-vnpay-meta:${orderId}`)
    },
  )
})

function LocationProbe() {
  const location = useLocation()
  return <output data-testid="location">{location.pathname + location.search}</output>
}
