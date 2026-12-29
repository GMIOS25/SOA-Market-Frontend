import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { CopyableId } from '@/components/shared'
import { Button } from '@/components/ui/button'
import { PasswordInput } from '@/components/ui/password-input'
import { StatusBadge } from '@/components/ui/status-badge'
import { formatDateTime } from '@/lib/format'
import { AuthAccountShell } from '../components/AuthAccountShell'
import {
  AuthApiError,
  apiChangePassword,
  apiGetMe,
  apiLogout,
  apiUpdateMe,
} from '../api'
import {
  changePasswordSchema,
  updateProfileSchema,
  type ChangePasswordFormValues,
  type UpdateProfileFormValues,
} from '../schemas'
import { clearAuthSession, updateSessionUser, useAuthSession } from '../session'

export function ProfilePage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const session = useAuthSession()

  const [profileMsg, setProfileMsg] = useState<string | null>(null)
  const [profileErr, setProfileErr] = useState<string | null>(null)
  const [pwMsg, setPwMsg] = useState<string | null>(null)
  const [pwErr, setPwErr] = useState<string | null>(null)
  const [showCurrentPassword, setShowCurrentPassword] = useState(false)
  const [showNewPassword, setShowNewPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)

  const meQuery = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: apiGetMe,
    enabled: Boolean(session.accessToken),
  })

  const profileForm = useForm<UpdateProfileFormValues>({
    resolver: zodResolver(updateProfileSchema),
    defaultValues: {
      fullName: session.user?.fullName ?? '',
      phone: session.user?.phone ?? '',
    },
  })

  const passwordForm = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: {
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
    },
  })

  useEffect(() => {
    if (meQuery.data) {
      updateSessionUser(meQuery.data)
      profileForm.reset({
        fullName: meQuery.data.fullName,
        phone: meQuery.data.phone,
      })
    }
  }, [meQuery.data, profileForm])

  const updateProfileMutation = useMutation({
    mutationFn: apiUpdateMe,
    onSuccess: (updated) => {
      updateSessionUser(updated)
      setProfileErr(null)
      setProfileMsg('Đã cập nhật thông tin hồ sơ.')
    },
    onError: (err) => {
      setProfileMsg(null)
      setProfileErr(err instanceof AuthApiError ? err.parsed.message : 'Cập nhật hồ sơ thất bại.')
    },
  })

  const changePasswordMutation = useMutation({
    mutationFn: apiChangePassword,
    onSuccess: () => {
      setPwErr(null)
      setPwMsg('Đổi mật khẩu thành công. Các phiên đăng nhập cũ đã được thu hồi.')
      passwordForm.reset()
    },
    onError: (err) => {
      setPwMsg(null)
      setPwErr(err instanceof AuthApiError ? err.parsed.message : 'Đổi mật khẩu thất bại.')
    },
    onSettled: () => {
      setShowCurrentPassword(false)
      setShowNewPassword(false)
      setShowConfirmPassword(false)
    },
  })

  const handleLogoutAll = async () => {
    try {
      await apiLogout({ allDevices: true })
    } catch {
      // ignore
    } finally {
      clearAuthSession()
      void navigate('/login', { replace: true })
    }
  }

  const user = meQuery.data ?? session.user

  return (
    <AuthAccountShell
      title={t('authProfile.profile.title')}
      subtitle="Quản lý thông tin tài khoản, đồng ý dữ liệu cá nhân và bảo mật phiên đăng nhập."
    >
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="soa-surface p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-4">
            <div className="space-y-1">
              <h2 className="text-lg font-semibold tracking-[-0.01em]">Thông tin cá nhân</h2>
              {user && <CopyableId value={user.userId} label="mã người dùng" />}
            </div>
            {user && <StatusBadge status={user.status} />}
          </div>

          {meQuery.isLoading ? (
            <div className="mt-4 space-y-3">
              <div className="h-10 animate-pulse rounded-md bg-muted" />
              <div className="h-10 animate-pulse rounded-md bg-muted" />
            </div>
          ) : (
            <form
              onSubmit={(e) =>
                void profileForm.handleSubmit((values) => updateProfileMutation.mutate(values))(e)
              }
              className="mt-5 space-y-4"
            >
              <div>
                <label htmlFor="prof-email" className="block text-sm font-medium text-foreground">
                  Email
                </label>
                <input
                  id="prof-email"
                  type="email"
                  disabled
                  value={user?.email ?? ''}
                  className="soa-input mt-1.5"
                />
              </div>

              <div>
                <label htmlFor="prof-fullName" className="block text-sm font-medium text-foreground">
                  Họ và tên
                </label>
                <input
                  id="prof-fullName"
                  type="text"
                  {...profileForm.register('fullName')}
                  className="soa-input mt-1.5"
                />
                {profileForm.formState.errors.fullName && (
                  <p className="mt-1 text-xs text-status-danger-foreground">
                    {profileForm.formState.errors.fullName.message}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="prof-phone" className="block text-sm font-medium text-foreground">
                  Số điện thoại
                </label>
                <input
                  id="prof-phone"
                  type="tel"
                  {...profileForm.register('phone')}
                  className="soa-input mt-1.5"
                />
                {profileForm.formState.errors.phone && (
                  <p className="mt-1 text-xs text-status-danger-foreground">
                    {profileForm.formState.errors.phone.message}
                  </p>
                )}
              </div>

              {user && (
                <div className="space-y-1.5 rounded-md border border-border bg-background/70 p-3.5 text-xs text-muted-foreground">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span>Vai trò:</span>
                    {(user.roles ?? []).map((r) => (
                      <span
                        key={r}
                        className="rounded-full border border-status-info-border bg-status-info px-2 py-0.5 font-medium text-status-info-foreground"
                      >
                        {t(`roles.${r}`, { defaultValue: r })}
                      </span>
                    ))}
                  </div>
                  {user.privacyConsentedAt && (
                    <p>
                      Đồng ý NĐ 13/2023 ({user.privacyPolicyVersion ?? 'v1'}) lúc{' '}
                      <span className="font-medium text-foreground tabular-nums">
                        {formatDateTime(user.privacyConsentedAt)}
                      </span>
                    </p>
                  )}
                </div>
              )}

              {profileMsg && (
                <p className="rounded-md border border-status-success-border bg-status-success px-3 py-2 text-xs text-status-success-foreground">
                  {profileMsg}
                </p>
              )}
              {profileErr && (
                <p
                  role="alert"
                  className="rounded-md border border-status-danger-border bg-status-danger px-3 py-2 text-xs text-status-danger-foreground"
                >
                  {profileErr}
                </p>
              )}

              <Button type="submit" disabled={updateProfileMutation.isPending}>
                {updateProfileMutation.isPending ? 'Đang lưu...' : t('authProfile.profile.saveProfile')}
              </Button>
            </form>
          )}
        </section>

        <section className="space-y-6">
          <div className="soa-surface p-5 sm:p-6">
            <h2 className="border-b border-border pb-4 text-lg font-semibold tracking-[-0.01em]">
              {t('authProfile.profile.changePasswordTitle')}
            </h2>

            <form
              onSubmit={(e) =>
                void passwordForm.handleSubmit((values) =>
                  changePasswordMutation.mutate({
                    currentPassword: values.currentPassword,
                    newPassword: values.newPassword,
                  }),
                )(e)
              }
              className="mt-5 space-y-4"
            >
              <div>
                <label htmlFor="pw-current" className="block text-sm font-medium text-foreground">
                  Mật khẩu hiện tại
                </label>
                <PasswordInput
                  id="pw-current"
                  autoComplete="current-password"
                  visible={showCurrentPassword}
                  onVisibleChange={setShowCurrentPassword}
                  wrapperClassName="mt-1.5"
                  {...passwordForm.register('currentPassword')}
                />
                {passwordForm.formState.errors.currentPassword && (
                  <p className="mt-1 text-xs text-status-danger-foreground">
                    {passwordForm.formState.errors.currentPassword.message}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="pw-new" className="block text-sm font-medium text-foreground">
                  Mật khẩu mới
                </label>
                <PasswordInput
                  id="pw-new"
                  autoComplete="new-password"
                  visible={showNewPassword}
                  onVisibleChange={setShowNewPassword}
                  wrapperClassName="mt-1.5"
                  {...passwordForm.register('newPassword')}
                />
                {passwordForm.formState.errors.newPassword && (
                  <p className="mt-1 text-xs text-status-danger-foreground">
                    {passwordForm.formState.errors.newPassword.message}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="pw-confirm" className="block text-sm font-medium text-foreground">
                  Xác nhận mật khẩu mới
                </label>
                <PasswordInput
                  id="pw-confirm"
                  autoComplete="new-password"
                  visible={showConfirmPassword}
                  onVisibleChange={setShowConfirmPassword}
                  wrapperClassName="mt-1.5"
                  {...passwordForm.register('confirmPassword')}
                />
                {passwordForm.formState.errors.confirmPassword && (
                  <p className="mt-1 text-xs text-status-danger-foreground">
                    {passwordForm.formState.errors.confirmPassword.message}
                  </p>
                )}
              </div>

              {pwMsg && (
                <p className="rounded-md border border-status-success-border bg-status-success px-3 py-2 text-xs text-status-success-foreground">
                  {pwMsg}
                </p>
              )}
              {pwErr && (
                <p
                  role="alert"
                  className="rounded-md border border-status-danger-border bg-status-danger px-3 py-2 text-xs text-status-danger-foreground"
                >
                  {pwErr}
                </p>
              )}

              <Button type="submit" disabled={changePasswordMutation.isPending}>
                {changePasswordMutation.isPending
                  ? 'Đang đổi mật khẩu...'
                  : t('authProfile.profile.changePasswordBtn')}
              </Button>
            </form>
          </div>

          <div className="soa-surface p-5 sm:p-6">
            <h2 className="text-base font-semibold text-foreground">Quản lý phiên đăng nhập</h2>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Đăng xuất toàn bộ phiên đang hoạt động trên mọi trình duyệt và thiết bị khác.
            </p>
            <Button
              type="button"
              variant="destructive-outline"
              onClick={() => void handleLogoutAll()}
              className="mt-4"
            >
              {t('authProfile.nav.logoutAll')}
            </Button>
          </div>
        </section>
      </div>
    </AuthAccountShell>
  )
}
