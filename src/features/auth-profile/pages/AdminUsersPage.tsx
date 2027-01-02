import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Download, Lock, Search, Shield, Unlock } from 'lucide-react'
import type { SvcIdn } from '@/api/generated'
import { AuditReasonDialog } from '@/components/shared'
import { StatusBadge } from '@/components/ui/status-badge'
import { TableScroll } from '@/components/ui/table-scroll'
import { exportPaginatedToCsv } from '@/lib/csv-export'
import { formatDateTime } from '@/lib/format'
import { AuthAccountShell } from '../components/AuthAccountShell'
import {
  AuthApiError,
  apiAdminListUsers,
  apiAdminLockUser,
  apiAdminUnlockUser,
  apiAdminUpdateUserRoles,
} from '../api'
import { useAuthSession } from '../session'

type AdminUser = SvcIdn.components['schemas']['UserSummary']

const ALL_ROLES = ['BUYER', 'SELLER', 'CS', 'ADMINISTRATOR'] as const

type PendingAction =
  | { kind: 'lock'; user: AdminUser }
  | { kind: 'unlock'; user: AdminUser }
  | { kind: 'roles'; user: AdminUser }
  | { kind: 'bulk-lock'; users: AdminUser[] }
  | { kind: 'bulk-unlock'; users: AdminUser[] }
  | null

export function AdminUsersPage() {
  const { t } = useTranslation()
  const session = useAuthSession()
  const queryClient = useQueryClient()

  const [searchInput, setSearchInput] = useState('')
  const [queryText, setQueryText] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [roleFilter, setRoleFilter] = useState('')
  const [page, setPage] = useState(1)

  const [pendingAction, setPendingAction] = useState<PendingAction>(null)
  const [selectedRoles, setSelectedRoles] = useState<string[]>([])
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([])
  const [bulkNotice, setBulkNotice] = useState<string | null>(null)
  const [exportingCsv, setExportingCsv] = useState(false)
  const [exportWarning, setExportWarning] = useState<string | null>(null)

  const usersQuery = useQuery({
    queryKey: ['admin', 'users', { page, q: queryText, status: statusFilter, role: roleFilter }],
    queryFn: () =>
      apiAdminListUsers({
        page,
        pageSize: 20,
        q: queryText || undefined,
        status: statusFilter || undefined,
        role: roleFilter || undefined,
      }),
    enabled: Boolean(session.accessToken),
  })

  const actionMutation = useMutation({
    mutationFn: async ({ action, reason }: { action: Exclude<PendingAction, null>; reason: string }) => {
      if (action.kind === 'lock') {
        return apiAdminLockUser(action.user.userId, { reason })
      }
      if (action.kind === 'unlock') {
        return apiAdminUnlockUser(action.user.userId, { reason })
      }
      if (action.kind === 'bulk-lock' || action.kind === 'bulk-unlock') {
        const results = await Promise.allSettled(
          action.users.map((u) =>
            action.kind === 'bulk-lock'
              ? apiAdminLockUser(u.userId, { reason })
              : apiAdminUnlockUser(u.userId, { reason }),
          ),
        )
        const succeeded = results.filter((r) => r.status === 'fulfilled').length
        const failed = results.length - succeeded
        setBulkNotice(`Đã xử lý ${succeeded}/${results.length} tài khoản (${failed} lỗi).`)
        setSelectedUserIds([])
        return null
      }
      return apiAdminUpdateUserRoles(action.user.userId, { roles: selectedRoles, reason })
    },
    onSuccess: () => {
      setPendingAction(null)
      void queryClient.invalidateQueries({ queryKey: ['admin', 'users'] })
    },
  })

  const openActionModal = (action: Exclude<PendingAction, null>) => {
    if (action.kind === 'roles') {
      setSelectedRoles(action.user.roles ?? ['BUYER'])
    }
    setPendingAction(action)
  }

  const toggleRole = (role: string) => {
    setSelectedRoles((prev) =>
      prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role],
    )
  }

  const users = usersQuery.data?.data ?? []
  const pagination = usersQuery.data?.pagination
  const roleLabel = (role: string) => t(`roles.${role}`, { defaultValue: role })
  // Tài khoản chưa xác thực chưa có vai trò nào; tài khoản khác thiếu vai trò là dữ liệu bất thường.
  const emptyRoleLabel = (user: AdminUser) =>
    user.status === 'PENDING_VERIFICATION' ? 'Chưa xác minh' : '—'
  const selectableUsers = users.filter((u) => u.userId !== session.user?.userId && u.status !== 'ANONYMIZED')
  const selectedUsers = selectableUsers.filter((u) => selectedUserIds.includes(u.userId))
  const allSelected = selectableUsers.length > 0 && selectedUsers.length === selectableUsers.length

  function toggleUserSelection(userId: string) {
    setSelectedUserIds((prev) => (prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]))
  }

  async function handleExportCsv() {
    setExportWarning(null)
    setExportingCsv(true)
    try {
      const res = await exportPaginatedToCsv({
        filename: 'danh-sach-tai-khoan.csv',
        knownTotalCount: pagination?.totalItems,
        fetchPage: (targetPage, targetPageSize) =>
          apiAdminListUsers({
            page: targetPage,
            pageSize: targetPageSize,
            q: queryText || undefined,
            status: statusFilter || undefined,
            role: roleFilter || undefined,
          }),
        columns: [
          { header: 'User ID', value: (u) => u.userId },
          { header: 'Họ tên', value: (u) => u.fullName || 'Người dùng đã xóa' },
          { header: 'Email', value: (u) => u.email },
          { header: 'SĐT', value: (u) => u.phone },
          { header: 'Vai trò', value: (u) => (u.roles ?? []).join('; ') },
          { header: 'Trạng thái', value: (u) => u.status },
          { header: 'Ngày tạo', value: (u) => u.createdAt },
        ],
      })
      if (res.status === 'too_large') {
        setExportWarning(`Số lượng bản ghi vượt quá ${res.maxRows} dòng. Vui lòng thu hẹp bộ lọc trước khi xuất CSV.`)
      }
    } catch {
      setExportWarning('Không thể tải đầy đủ dữ liệu để xuất CSV. Vui lòng thử lại.')
    } finally {
      setExportingCsv(false)
    }
  }

  return (
    <AuthAccountShell
      title={t('authProfile.adminUsers.title')}
      subtitle={t('authProfile.adminUsers.subtitle')}
    >
      <div className="mb-4 flex flex-col gap-3 rounded-lg border border-border bg-card p-4 sm:flex-row sm:items-center">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            setPage(1)
            setQueryText(searchInput.trim())
          }}
          className="flex flex-1 gap-2"
        >
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Tìm theo email, họ tên hoặc SĐT..."
              aria-label="Tìm kiếm tài khoản"
              className="h-10 w-full rounded-md border border-input bg-card pr-3 pl-9 text-sm focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
          <button
            type="submit"
            className="inline-flex h-10 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary-hover"
          >
            Tìm
          </button>
        </form>

        <div className="flex flex-wrap gap-2">
          <select
            aria-label="Lọc theo trạng thái"
            value={statusFilter}
            onChange={(e) => {
              setPage(1)
              setStatusFilter(e.target.value)
            }}
            className="h-10 rounded-md border border-input bg-card px-3 text-sm"
          >
            <option value="">Tất cả trạng thái</option>
            <option value="ACTIVE">Đang hoạt động</option>
            <option value="PENDING_VERIFICATION">Chờ xác thực</option>
            <option value="LOCKED">Bị khóa</option>
            <option value="PENDING_DELETION">Chờ xóa tài khoản</option>
            <option value="ANONYMIZED">Đã ẩn danh hóa</option>
          </select>

          <select
            aria-label="Lọc theo vai trò"
            value={roleFilter}
            onChange={(e) => {
              setPage(1)
              setRoleFilter(e.target.value)
            }}
            className="h-10 rounded-md border border-input bg-card px-3 text-sm"
          >
            <option value="">Tất cả vai trò</option>
            {ALL_ROLES.map((r) => (
              <option key={r} value={r}>
                {roleLabel(r)}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={users.length === 0 || exportingCsv}
            onClick={() => void handleExportCsv()}
            className="inline-flex h-10 items-center gap-1.5 rounded-md border border-input bg-card px-3 text-sm font-medium hover:bg-muted disabled:opacity-40"
          >
            <Download className="size-4" aria-hidden="true" />
            {exportingCsv ? 'Đang xuất CSV...' : 'Xuất CSV'}
          </button>
        </div>
      </div>

      {exportWarning && (
        <p role="alert" className="mb-3 rounded-lg border border-status-warning-border bg-status-warning px-4 py-2 text-xs text-status-warning-foreground">
          {exportWarning}
        </p>
      )}
      {bulkNotice && (
        <p role="status" className="mb-3 rounded-lg border border-status-info-border bg-status-info px-4 py-2 text-xs text-status-info-foreground">
          {bulkNotice}
        </p>
      )}
      {selectedUsers.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/30 bg-primary-soft px-4 py-2.5 text-sm">
          <span className="font-medium text-primary">Đã chọn {selectedUsers.length} tài khoản</span>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => openActionModal({ kind: 'bulk-unlock', users: selectedUsers.filter((u) => u.status === 'LOCKED') })}
              disabled={!selectedUsers.some((u) => u.status === 'LOCKED')}
              className="inline-flex h-8 items-center gap-1 rounded-md border border-status-success-border bg-status-success px-2.5 text-xs font-medium text-status-success-foreground disabled:opacity-40"
            >
              <Unlock className="size-3.5" aria-hidden="true" />
              Mở khóa đã chọn
            </button>
            <button
              type="button"
              onClick={() => openActionModal({ kind: 'bulk-lock', users: selectedUsers.filter((u) => u.status !== 'LOCKED') })}
              disabled={!selectedUsers.some((u) => u.status !== 'LOCKED')}
              className="inline-flex h-8 items-center gap-1 rounded-md border border-status-danger-border bg-status-danger px-2.5 text-xs font-medium text-status-danger-foreground disabled:opacity-40"
            >
              <Lock className="size-3.5" aria-hidden="true" />
              Khóa đã chọn
            </button>
            <button
              type="button"
              onClick={() => setSelectedUserIds([])}
              className="h-8 rounded-md px-2 text-xs text-muted-foreground hover:text-foreground"
            >
              Bỏ chọn
            </button>
          </div>
        </div>
      )}

      {usersQuery.isLoading ? (
        <div className="space-y-3">
          <div className="h-16 animate-pulse rounded-lg bg-muted" />
          <div className="h-16 animate-pulse rounded-lg bg-muted" />
          <div className="h-16 animate-pulse rounded-lg bg-muted" />
        </div>
      ) : users.length === 0 ? (
        <div className="rounded-lg border border-border bg-card p-10 text-center text-sm text-muted-foreground">
          Không tìm thấy tài khoản nào khớp bộ lọc.
        </div>
      ) : (
        <>
          {/* Desktop table */}
          <TableScroll stickyEnd label="Danh sách tài khoản" className="hidden rounded-lg border border-border bg-card md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/40 text-xs font-medium text-muted-foreground">
                <tr>
                  <th className="w-10 px-3 py-3">
                    <input
                      type="checkbox"
                      aria-label="Chọn tất cả tài khoản"
                      checked={allSelected}
                      onChange={(e) =>
                        setSelectedUserIds(e.target.checked ? selectableUsers.map((u) => u.userId) : [])
                      }
                      className="size-4 rounded border-input"
                    />
                  </th>
                  <th className="px-3 py-3">Tài khoản</th>
                  <th className="px-3 py-3">Vai trò</th>
                  <th className="px-3 py-3">Trạng thái</th>
                  <th className="px-3 py-3">Ngày tạo</th>
                  <th className="soa-sticky-col soa-th-muted px-3 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {users.map((u) => (
                  <tr key={u.userId} className="group hover:bg-muted/30">
                    <td className="px-3 py-3">
                      <input
                        type="checkbox"
                        aria-label={`Chọn ${u.email}`}
                        disabled={u.userId === session.user?.userId || u.status === 'ANONYMIZED'}
                        checked={selectedUserIds.includes(u.userId)}
                        onChange={() => toggleUserSelection(u.userId)}
                        className="size-4 rounded border-input disabled:opacity-40"
                      />
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-medium text-foreground">{u.fullName || 'Người dùng đã xóa'}</p>
                      <p className="text-xs text-muted-foreground">
                        {u.email}
                        {u.phone ? (
                          <>
                            {' • '}
                            <span className="font-mono">{u.phone}</span>
                          </>
                        ) : null}
                      </p>
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex max-w-56 flex-wrap gap-1">
                        {(u.roles ?? []).length === 0 ? (
                          <span className="text-xs text-muted-foreground">{emptyRoleLabel(u)}</span>
                        ) : (
                          (u.roles ?? []).map((r) => (
                            <span
                              key={r}
                              className="whitespace-nowrap rounded-full border border-status-info-border bg-status-info px-2 py-0.5 text-xs font-medium text-status-info-foreground"
                            >
                              {roleLabel(r)}
                            </span>
                          ))
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <StatusBadge status={u.status} />
                    </td>
                    <td className="px-3 py-3 text-xs whitespace-nowrap text-muted-foreground">
                      {formatDateTime(u.createdAt)}
                    </td>
                    <td className="soa-sticky-col bg-card px-3 py-3 text-right group-hover:bg-muted/30">
                      <div className="inline-flex flex-col items-end gap-1.5">
                        <button
                          type="button"
                          disabled={u.status === 'ANONYMIZED'}
                          onClick={() => openActionModal({ kind: 'roles', user: u })}
                          className="inline-flex h-8 items-center gap-1 rounded-md border border-input bg-card px-2.5 text-xs font-medium whitespace-nowrap hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Shield className="size-3.5" aria-hidden="true" />
                          Phân quyền
                        </button>
                        {u.status === 'LOCKED' ? (
                          <button
                            type="button"
                            onClick={() => openActionModal({ kind: 'unlock', user: u })}
                            className="inline-flex h-8 items-center gap-1 rounded-md border border-status-success-border bg-status-success px-2.5 text-xs font-medium text-status-success-foreground hover:opacity-90"
                          >
                            <Unlock className="size-3.5" aria-hidden="true" />
                            Mở khóa
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={u.userId === session.user?.userId || u.status === 'ANONYMIZED'}
                            onClick={() => openActionModal({ kind: 'lock', user: u })}
                            className="inline-flex h-8 items-center gap-1 rounded-md border border-status-danger-border bg-status-danger px-2.5 text-xs font-medium text-status-danger-foreground hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <Lock className="size-3.5" aria-hidden="true" />
                            Khóa
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>

          {/* Mobile stacked cards (360px safe) */}
          <div className="space-y-3 md:hidden">
            {users.map((u) => (
              <article key={u.userId} className="rounded-lg border border-border bg-card p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{u.fullName || 'Người dùng đã xóa'}</p>
                    <p className="truncate text-xs text-muted-foreground">{u.email}</p>
                  </div>
                  <StatusBadge status={u.status} />
                </div>
                <div className="mt-2 flex flex-wrap gap-1">
                  {(u.roles ?? []).length === 0 ? (
                    <span className="text-xs text-muted-foreground">{emptyRoleLabel(u)}</span>
                  ) : (
                    (u.roles ?? []).map((r) => (
                      <span
                        key={r}
                        className="whitespace-nowrap rounded-full border border-status-info-border bg-status-info px-2 py-0.5 text-xs font-medium text-status-info-foreground"
                      >
                        {roleLabel(r)}
                      </span>
                    ))
                  )}
                </div>
                <div className="mt-3 flex flex-wrap gap-2 border-t border-border pt-3">
                  <button
                    type="button"
                    disabled={u.status === 'ANONYMIZED'}
                    onClick={() => openActionModal({ kind: 'roles', user: u })}
                    className="inline-flex h-9 items-center gap-1 rounded-md border border-input bg-card px-3 text-xs font-medium whitespace-nowrap disabled:opacity-40"
                  >
                    Phân quyền
                  </button>
                  {u.status === 'LOCKED' ? (
                    <button
                      type="button"
                      onClick={() => openActionModal({ kind: 'unlock', user: u })}
                      className="inline-flex h-9 items-center gap-1 rounded-md border border-status-success-border bg-status-success px-3 text-xs font-medium text-status-success-foreground"
                    >
                      Mở khóa
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={u.userId === session.user?.userId || u.status === 'ANONYMIZED'}
                      onClick={() => openActionModal({ kind: 'lock', user: u })}
                      className="inline-flex h-9 items-center gap-1 rounded-md border border-status-danger-border bg-status-danger px-3 text-xs font-medium text-status-danger-foreground disabled:opacity-40"
                    >
                      Khóa tài khoản
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>

          {pagination && pagination.totalPages > 1 && (
            <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
              <span>
                Trang {pagination.page} / {pagination.totalPages} ({pagination.totalItems} tài khoản)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="h-8 rounded-md border border-input bg-card px-3 font-medium text-foreground disabled:opacity-40"
                >
                  Trước
                </button>
                <button
                  type="button"
                  disabled={page >= pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="h-8 rounded-md border border-input bg-card px-3 font-medium text-foreground disabled:opacity-40"
                >
                  Sau
                </button>
              </div>
            </div>
          )}
        </>
      )}

      <AuditReasonDialog
        open={Boolean(pendingAction)}
        onOpenChange={(open) => {
          if (!open) setPendingAction(null)
        }}
        title={
          pendingAction?.kind === 'lock'
            ? `Khóa tài khoản ${pendingAction.user.email}`
            : pendingAction?.kind === 'unlock'
              ? `Mở khóa tài khoản ${pendingAction.user.email}`
              : pendingAction?.kind === 'bulk-lock'
                ? `Khóa ${pendingAction.users.length} tài khoản đã chọn`
                : pendingAction?.kind === 'bulk-unlock'
                  ? `Mở khóa ${pendingAction.users.length} tài khoản đã chọn`
                  : `Phân quyền tài khoản ${pendingAction?.user.email ?? ''}`
        }
        description={
          pendingAction?.kind === 'lock' || pendingAction?.kind === 'bulk-lock'
            ? 'Người dùng sẽ bị đăng xuất khỏi mọi thiết bị ngay lập tức và không thể đăng nhập cho đến khi được mở khóa.'
            : undefined
        }
        variant={pendingAction?.kind === 'lock' || pendingAction?.kind === 'bulk-lock' ? 'destructive' : 'default'}
        confirmDisabled={pendingAction?.kind === 'roles' && selectedRoles.length === 0}
        onConfirm={async (reason) => {
          if (!pendingAction) return
          try {
            await actionMutation.mutateAsync({ action: pendingAction, reason })
          } catch (err) {
            // AuditReasonDialog giữ dialog mở và hiển thị message của lỗi ném ra.
            throw err instanceof AuthApiError ? err : new Error('Thao tác quản trị thất bại.')
          }
        }}
      >
        {pendingAction?.kind === 'roles' && (
          <fieldset>
            <legend className="text-sm font-medium">Chọn vai trò cho tài khoản</legend>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {ALL_ROLES.map((role) => (
                <label
                  key={role}
                  className="flex items-center gap-2 rounded-md border border-input bg-card px-3 py-2 text-sm"
                >
                  <input
                    type="checkbox"
                    checked={selectedRoles.includes(role)}
                    onChange={() => toggleRole(role)}
                    className="size-4 rounded border-input"
                  />
                  <span>{roleLabel(role)}</span>
                </label>
              ))}
            </div>
            {selectedRoles.length === 0 && (
              <p className="mt-2 text-xs text-status-danger-foreground">Phải chọn ít nhất 1 vai trò cho người dùng.</p>
            )}
          </fieldset>
        )}
      </AuditReasonDialog>
    </AuthAccountShell>
  )
}
