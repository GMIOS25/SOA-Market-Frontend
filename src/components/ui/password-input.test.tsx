// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import '@/lib/i18n'
import { PasswordInput } from './password-input'

afterEach(() => {
  cleanup()
})

describe('PasswordInput', () => {
  it('defaults to hidden password type with accessible Vietnamese toggle attributes', () => {
    render(
      <div>
        <label htmlFor="pw-field">Mật khẩu</label>
        <PasswordInput id="pw-field" defaultValue="Secret123" />
      </div>,
    )

    const input = screen.getByLabelText('Mật khẩu') as HTMLInputElement
    const toggle = screen.getByRole('button', { name: 'Hiện mật khẩu' }) as HTMLButtonElement

    expect(input.type).toBe('password')
    expect(toggle.type).toBe('button')
    expect(toggle.id).toBe('pw-field-toggle')
    expect(toggle.getAttribute('aria-pressed')).toBe('false')
    expect(toggle.getAttribute('aria-controls')).toBe('pw-field')
  })

  it('toggles between hidden and visible while preserving the input value', async () => {
    const user = userEvent.setup()
    render(
      <div>
        <label htmlFor="pw-toggle">Mật khẩu</label>
        <PasswordInput id="pw-toggle" />
      </div>,
    )

    const input = screen.getByLabelText('Mật khẩu') as HTMLInputElement
    await user.type(input, 'MatKhau@123')

    const showBtn = screen.getByRole('button', { name: 'Hiện mật khẩu' })
    await user.click(showBtn)

    expect(input.type).toBe('text')
    expect(input.value).toBe('MatKhau@123')
    const hideBtn = screen.getByRole('button', { name: 'Ẩn mật khẩu' })
    expect(hideBtn.getAttribute('aria-pressed')).toBe('true')

    await user.click(hideBtn)

    expect(input.type).toBe('password')
    expect(input.value).toBe('MatKhau@123')
    expect(screen.getByRole('button', { name: 'Hiện mật khẩu' }).getAttribute('aria-pressed')).toBe('false')
  })

  it('supports Tab, Enter, and Space keyboard activation without submitting the form', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault())

    render(
      <form onSubmit={onSubmit}>
        <label htmlFor="pw-kb">Mật khẩu</label>
        <PasswordInput id="pw-kb" defaultValue="Abc12345" />
        <button type="submit">Gửi</button>
      </form>,
    )

    const input = screen.getByLabelText('Mật khẩu') as HTMLInputElement
    const toggle = screen.getByRole('button', { name: 'Hiện mật khẩu' })

    input.focus()
    await user.tab()
    expect(document.activeElement).toBe(toggle)

    await user.keyboard('{Enter}')
    expect(input.type).toBe('text')
    expect(toggle.getAttribute('aria-label')).toBe('Ẩn mật khẩu')
    expect(toggle.getAttribute('aria-pressed')).toBe('true')
    expect(onSubmit).not.toHaveBeenCalled()

    await user.keyboard(' ')
    expect(input.type).toBe('password')
    expect(toggle.getAttribute('aria-label')).toBe('Hiện mật khẩu')
    expect(toggle.getAttribute('aria-pressed')).toBe('false')
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('never submits an enclosing form when clicking the toggle button', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault())

    render(
      <form onSubmit={onSubmit}>
        <label htmlFor="pw-no-submit">Mật khẩu</label>
        <PasswordInput id="pw-no-submit" defaultValue="Abc12345" />
        <button type="submit">Đăng nhập</button>
      </form>,
    )

    await user.click(screen.getByRole('button', { name: 'Hiện mật khẩu' }))
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('resets uncontrolled visibility to hidden on native form reset', async () => {
    const user = userEvent.setup()
    const { container } = render(
      <form>
        <label htmlFor="pw-reset">Mật khẩu</label>
        <PasswordInput id="pw-reset" defaultValue="Abc12345" />
      </form>,
    )

    const input = screen.getByLabelText('Mật khẩu') as HTMLInputElement
    await user.click(screen.getByRole('button', { name: 'Hiện mật khẩu' }))
    expect(input.type).toBe('text')

    const form = container.querySelector('form')
    expect(form).not.toBeNull()
    fireEvent.reset(form!)

    expect(input.type).toBe('password')
    expect(screen.getByRole('button', { name: 'Hiện mật khẩu' }).getAttribute('aria-pressed')).toBe('false')
  })

  it('supports controlled visible and onVisibleChange props', async () => {
    const user = userEvent.setup()
    const onVisibleChange = vi.fn()

    function ControlledHarness() {
      const [visible, setVisible] = useState(false)
      return (
        <div>
          <label htmlFor="pw-ctrl">Mật khẩu</label>
          <PasswordInput
            id="pw-ctrl"
            visible={visible}
            onVisibleChange={(next) => {
              onVisibleChange(next)
              setVisible(next)
            }}
          />
        </div>
      )
    }

    render(<ControlledHarness />)

    const input = screen.getByLabelText('Mật khẩu') as HTMLInputElement
    expect(input.type).toBe('password')

    await user.click(screen.getByRole('button', { name: 'Hiện mật khẩu' }))
    expect(onVisibleChange).toHaveBeenCalledWith(true)
    expect(input.type).toBe('text')

    await user.click(screen.getByRole('button', { name: 'Ẩn mật khẩu' }))
    expect(onVisibleChange).toHaveBeenCalledWith(false)
    expect(input.type).toBe('password')
  })
})
