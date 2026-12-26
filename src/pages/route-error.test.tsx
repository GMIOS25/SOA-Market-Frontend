// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import '@/lib/i18n'
import { RouteErrorPage } from './RouteErrorPage'

function Boom(): never {
  throw new Error('Cannot read properties of undefined (reading slice)')
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('RouteErrorPage', () => {
  it('replaces the default React Router error screen with a Vietnamese page, error code and recovery actions', () => {
    const logSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const router = createMemoryRouter([{ path: '/', element: <Boom />, errorElement: <RouteErrorPage /> }])
    render(<RouterProvider router={router} />)

    expect(screen.getByRole('heading', { level: 1, name: 'Đã xảy ra lỗi hiển thị' })).toBeTruthy()
    expect(screen.queryByText(/Unexpected Application Error/)).toBeNull()
    expect(screen.getByText(/Mã lỗi/).textContent).toMatch(/Mã lỗi: [0-9A-F]{8}/)
    expect(screen.getByRole('button', { name: 'Tải lại trang' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Về trang chủ' }).getAttribute('href')).toBe('/')

    // Stack trace chỉ nằm trong khung "Chi tiết kỹ thuật" (dev), đóng sẵn — không hiện thẳng cho người dùng.
    const details = screen.getByText(/Chi tiết kỹ thuật/).closest('details')!
    expect(details.open).toBe(false)
    expect(logSpy).toHaveBeenCalled()
  })
})
