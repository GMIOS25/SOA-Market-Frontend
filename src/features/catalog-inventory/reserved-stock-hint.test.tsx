// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TooltipProvider } from '@/components/ui/tooltip'
import '@/lib/i18n'
import { ReservedStockHint } from './components/ReservedStockHint'

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('ReservedStockHint', () => {
  it('explains on hover why reserved stock can be 0 after an order is paid', async () => {
    const user = userEvent.setup()
    render(
      <TooltipProvider>
        <ReservedStockHint />
      </TooltipProvider>,
    )

    await user.hover(screen.getByRole('button', { name: 'Giải thích số đang giữ chỗ' }))

    expect((await screen.findByRole('tooltip')).textContent).toContain('giữ chỗ về 0 là bình thường')
  })
})
