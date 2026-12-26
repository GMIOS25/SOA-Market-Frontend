// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'
import '@/lib/i18n'
import { UserMenu } from './UserMenu'

afterEach(() => cleanup())

const user = (roles: string[]) => ({
  userId: 'u-1',
  email: 'khanh@soa.vn',
  fullName: 'Nguyễn Nhật Khánh',
  phone: '0901234567',
  status: 'ACTIVE',
  roles,
  createdAt: '',
})

describe('UserMenu trigger', () => {
  it('has an accessible name that contains the visible role label (WCAG 2.5.3)', () => {
    render(
      <MemoryRouter>
        <UserMenu user={user(['ADMINISTRATOR'])} variant="ops" />
      </MemoryRouter>,
    )
    const trigger = screen.getByRole('button', { name: 'Tài khoản Quản trị viên' })
    expect(trigger.hasAttribute('aria-label')).toBe(false)
  })
})
