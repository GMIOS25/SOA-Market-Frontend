import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery } from '@tanstack/react-query'
import { AlertTriangle, Mail, RefreshCw, ShieldAlert, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import type { SvcIdn } from '@/api/generated'
import { safeRedirect } from '@/app/redirects'
import { CopyableId } from '@/components/shared'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { PasswordInput } from '@/components/ui/password-input'
import { StatusBadge } from '@/components/ui/status-badge'
import { formatDateTime } from '@/lib/format'
import { AuthAccountShell } from '../components/AuthAccountShell'
import { StepUpEmailOtpButton } from '../components/StepUpEmailOtpButton'
import {
  AuthApiError,
  apiChangePassword,
  apiGetDeletionEligibility,
  apiGetMe,
  apiInitiateEmailChange,
  apiLogout,
  apiRequestDeletion,
  apiResendEmailChangeOTP,
  apiUpdateMe,
  apiVerifyEmailChange,
} from '../api'
import {
  changePasswordSchema,
  updateProfileSchema,
  type ChangePasswordFormValues,
  type UpdateProfileFormValues,
} from '../schemas'
import { clearAuthSession, updateSessionUser, useAuthSession } from '../session'

type EmailChallengeState = SvcIdn.components['schemas']['EmailChangeChallengeResult']

export function ProfilePage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const session = useAuthSession()

  const [profileMsg, setProfileMsg] = useState<string | null>(null)
  const [profileErr, setProfileErr] = useState<string | null>(null)
  const [pwMsg, setPwMsg] = useState<string | null>(null)
  const [pwErr, setPwErr] = useState<string | null>(null)
  const [pwNeedsMfa, setPwNeedsMfa] = useState(false)
  const [showCurrentPassword, setShowCurrentPassword] = useState(false)
  const [showNewPassword, setShowNewPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [showEmailPw, setShowEmailPw] = useState(false)
  const [showDelPw, setShowDelPw] = useState(false)

  // Change Email Dialog state
  const [emailDialogOpen, setEmailDialogOpen] = useState(false)
  const [newEmailInput, setNewEmailInput] = useState('')
  const [emailPwInput, setEmailPwInput] = useState('')
  const [emailMfaInput, setEmailMfaInput] = useState('')
  const [emailChallenge, setEmailChallenge] = useState<EmailChallengeState | null>(null)
  const [emailOtpNew, setEmailOtpNew] = useState('')
  const [emailOtpOld, setEmailOtpOld] = useState('')
  const [emailErr, setEmailErr] = useState<string | null>(null)
  const [emailInfo, setEmailInfo] = useState<string | null>(null)
  const [emailCooldown, setEmailCooldown] = useState(0)

  // Account Deletion Dialog state
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [delPassword, setDelPassword] = useState('')
  const [delMfaCode, setDelMfaCode] = useState('')
  const [delPhrase, setDelPhrase] = useState('')
  const [delReason, setDelReason] = useState('')
  const [delErr, setDelErr] = useState<string | null>(null)

  useEffect(() => {
    if (emailCooldown <= 0) return
    const timer = window.setInterval(() => {
      setEmailCooldown((prev) => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [emailCooldown])

  const meQuery = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: apiGetMe,
    enabled: Boolean(session.accessToken),
  })

  const eligQuery = useQuery({
    queryKey: ['auth', 'deletion-eligibility'],
    queryFn: apiGetDeletionEligibility,
    enabled: deleteDialogOpen && Boolean(session.accessToken),
    retry: false,
    staleTime: 0,
    gcTime: 0,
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
      mfaCode: '',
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
      setPwNeedsMfa(false)
      passwordForm.reset()
      clearAuthSession()
      void navigate('/login?passwordChanged=1', { replace: true })
    },
    onError: (err) => {
      setPwMsg(null)
      if (err instanceof AuthApiError) {
        if (err.parsed.code === 'MFA_CODE_REQUIRED') setPwNeedsMfa(true)
        setPwErr(err.parsed.message)
      } else {
        setPwErr('Đổi mật khẩu thất bại.')
      }
    },
    onSettled: () => {
      setShowCurrentPassword(false)
      setShowNewPassword(false)
      setShowConfirmPassword(false)
    },
  })

  const initiateEmailMutation = useMutation({
    mutationFn: () =>
      apiInitiateEmailChange({
        newEmail: newEmailInput.trim(),
        currentPassword: emailPwInput,
        mfaCode: emailMfaInput.trim() || undefined,
      }),
    onSuccess: (res) => {
      setEmailErr(null)
      setEmailChallenge(res)
      setEmailCooldown(60)
      setEmailInfo(
        res.oldEmailVerificationRequired
          ? `Đã gửi mã OTP đến email hiện tại và ${res.maskedEmail}.`
          : `Đã gửi mã OTP xác nhận đến ${res.maskedEmail}.`,
      )
    },
    onError: (err) => {
      setEmailErr(err instanceof AuthApiError ? err.parsed.message : 'Không thể khởi tạo đổi email.')
    },
    onSettled: () => {
      setShowEmailPw(false)
    },
  })

  const verifyEmailMutation = useMutation({
    mutationFn: () =>
      apiVerifyEmailChange({
        challengeId: emailChallenge!.challengeId,
        code: emailOtpNew.trim(),
        oldEmailCode: emailOtpOld.trim() || undefined,
      }),
    onSuccess: () => {
      setEmailDialogOpen(false)
      clearAuthSession()
      void navigate('/login?emailChanged=1', { replace: true })
    },
    onError: (err) => {
      setEmailErr(err instanceof AuthApiError ? err.parsed.message : 'Xác nhận đổi email thất bại.')
    },
  })

  const resendEmailMutation = useMutation({
    mutationFn: () => apiResendEmailChangeOTP({ challengeId: emailChallenge!.challengeId }),
    onSuccess: () => {
      setEmailErr(null)
      setEmailCooldown(60)
      setEmailInfo('Đã gửi lại mã OTP xác nhận đổi email.')
    },
    onError: (err) => {
      if (err instanceof AuthApiError) {
        if (err.parsed.retryAfterSeconds) setEmailCooldown(err.parsed.retryAfterSeconds)
        setEmailErr(err.parsed.message)
      } else {
        setEmailErr('Không thể gửi lại mã OTP.')
      }
    },
  })

  const requestDeletionMutation = useMutation({
    mutationFn: () =>
      apiRequestDeletion({
        currentPassword: delPassword,
        mfaCode: delMfaCode.trim() || undefined,
        confirmPhrase: delPhrase.trim(),
        reason: delReason.trim() || undefined,
      }),
    onSuccess: (res) => {
      setDeleteDialogOpen(false)
      clearAuthSession()
      void navigate(
        res.status === 'ANONYMIZED' ? '/login?deletionCompleted=1' : '/login?deletionRequested=1',
        { replace: true },
      )
    },
    onError: (err) => {
      setDelErr(err instanceof AuthApiError ? err.parsed.message : 'Không thể gửi yêu cầu xóa tài khoản.')
    },
    onSettled: () => {
      setShowDelPw(false)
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

  const openEmailDialog = () => {
    setNewEmailInput('')
    setEmailPwInput('')
    setEmailMfaInput('')
    setEmailChallenge(null)
    setEmailOtpNew('')
    setEmailOtpOld('')
    setEmailErr(null)
    setEmailInfo(null)
    setShowEmailPw(false)
    setEmailDialogOpen(true)
  }

  const openDeleteDialog = () => {
    setDelPassword('')
    setDelMfaCode('')
    setDelPhrase('')
    setDelReason('')
    setDelErr(null)
    setShowDelPw(false)
    setDeleteDialogOpen(true)
  }

  const user = meQuery.data ?? session.user
  const showMfaOnPassword = Boolean(user?.mfaEnabled || pwNeedsMfa)
  const eligData = eligQuery.data
  const eligError = eligQuery.isError
    ? eligQuery.error instanceof AuthApiError
      ? eligQuery.error.parsed.message
      : 'Không thể kiểm tra điều kiện xóa tài khoản lúc này. Vui lòng thử lại sau.'
    : null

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
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="prof-email" className="block text-sm font-medium text-foreground">
                    Email
                  </label>
                  <Button type="button" variant="link" size="xs" className="h-auto p-0" onClick={openEmailDialog}>
                    <Mail className="size-3.5" aria-hidden="true" />
                    Đổi email
                  </Button>
                </div>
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
                void passwordForm.handleSubmit((values) => {
                  const trimmedMfa = values.mfaCode?.trim() || ''
                  if (showMfaOnPassword && !trimmedMfa) {
                    passwordForm.setError('mfaCode', {
                      message: 'Vui lòng nhập mã xác thực 2FA hoặc mã dự phòng.',
                    })
                    return
                  }
                  changePasswordMutation.mutate({
                    currentPassword: values.currentPassword,
                    newPassword: values.newPassword,
                    mfaCode: trimmedMfa || undefined,
                  })
                })(e)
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

              {showMfaOnPassword && (
                <div>
                  <label htmlFor="pw-mfa" className="block text-sm font-medium text-foreground">
                    Mã xác thực 2FA hoặc mã dự phòng
                  </label>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Tài khoản của bạn đã bật 2FA. Vui lòng nhập mã 6 số từ ứng dụng xác thực, mã Email OTP hoặc mã dự phòng để đổi mật khẩu.
                  </p>
                  <input
                    id="pw-mfa"
                    type="text"
                    autoComplete="one-time-code"
                    placeholder="123456 hoặc XXXX-XXXX"
                    className="soa-input mt-1.5 font-mono"
                    {...passwordForm.register('mfaCode')}
                  />
                  {passwordForm.formState.errors.mfaCode && (
                    <p className="mt-1 text-xs text-status-danger-foreground">
                      {passwordForm.formState.errors.mfaCode.message}
                    </p>
                  )}
                  {user?.mfaMethod === 'EMAIL_OTP' && (
                    <StepUpEmailOtpButton className="mt-2" />
                  )}
                </div>
              )}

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

          <div className="rounded-lg border border-status-danger-border bg-status-danger/20 p-5 sm:p-6">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 size-5 shrink-0 text-status-danger-foreground" aria-hidden="true" />
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-status-danger-foreground">
                  Vùng nguy hiểm — Xóa tài khoản
                </h2>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Yêu cầu xóa sẽ chuyển tài khoản sang trạng thái chờ xóa trong thời gian ân hạn trước khi ẩn danh hóa dữ liệu cá nhân theo Nghị định 13/2023/NĐ-CP.
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="destructive-outline"
              onClick={openDeleteDialog}
              className="mt-4"
            >
              <Trash2 className="size-4" aria-hidden="true" />
              Yêu cầu xóa tài khoản
            </Button>
          </div>
        </section>
      </div>

      {/* Dual-step Change Email Dialog */}
      <Dialog open={emailDialogOpen} onOpenChange={setEmailDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Đổi địa chỉ email</DialogTitle>
            <DialogDescription>
              {emailChallenge
                ? `Nhập mã xác thực OTP đã gửi để hoàn tất đổi sang ${emailChallenge.maskedEmail}.`
                : 'Sau khi đổi email thành công, toàn bộ phiên đăng nhập cũ sẽ bị thu hồi.'}
            </DialogDescription>
          </DialogHeader>

          {emailInfo && (
            <p className="rounded-md border border-status-info-border bg-status-info px-3 py-2 text-xs text-status-info-foreground">
              {emailInfo}
            </p>
          )}
          {emailErr && (
            <p role="alert" className="rounded-md border border-status-danger-border bg-status-danger px-3 py-2 text-xs text-status-danger-foreground">
              {emailErr}
            </p>
          )}

          {!emailChallenge ? (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                initiateEmailMutation.mutate()
              }}
              className="space-y-3"
            >
              <div>
                <label htmlFor="chg-email-new" className="block text-sm font-medium">
                  Email mới
                </label>
                <input
                  id="chg-email-new"
                  type="email"
                  required
                  value={newEmailInput}
                  onChange={(e) => setNewEmailInput(e.target.value)}
                  className="soa-input mt-1.5"
                  placeholder="new-email@example.com"
                />
              </div>
              <div>
                <label htmlFor="chg-email-pw" className="block text-sm font-medium">
                  Mật khẩu hiện tại
                </label>
                <PasswordInput
                  id="chg-email-pw"
                  required
                  autoComplete="current-password"
                  visible={showEmailPw}
                  onVisibleChange={setShowEmailPw}
                  wrapperClassName="mt-1.5"
                  value={emailPwInput}
                  onChange={(e) => setEmailPwInput(e.target.value)}
                />
              </div>
              {user?.mfaEnabled && (
                <div>
                  <label htmlFor="chg-email-mfa" className="block text-sm font-medium">
                    Mã xác thực 2FA
                  </label>
                  <input
                    id="chg-email-mfa"
                    type="text"
                    required
                    value={emailMfaInput}
                    onChange={(e) => setEmailMfaInput(e.target.value)}
                    placeholder="123456 hoặc XXXX-XXXX"
                    className="soa-input mt-1.5 font-mono"
                  />
                  {user?.mfaMethod === 'EMAIL_OTP' && (
                    <StepUpEmailOtpButton className="mt-2" />
                  )}
                </div>
              )}
              <DialogFooter>
                <Button type="button" variant="ghost" onClick={() => setEmailDialogOpen(false)}>
                  Hủy
                </Button>
                <Button
                  type="submit"
                  disabled={
                    initiateEmailMutation.isPending ||
                    !newEmailInput ||
                    !emailPwInput ||
                    (Boolean(user?.mfaEnabled) && emailMfaInput.trim().length < 6)
                  }
                >
                  {initiateEmailMutation.isPending ? 'Đang gửi OTP...' : 'Gửi mã xác nhận'}
                </Button>
              </DialogFooter>
            </form>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                verifyEmailMutation.mutate()
              }}
              className="space-y-3"
            >
              {emailChallenge.oldEmailVerificationRequired && (
                <div>
                  <label htmlFor="chg-email-old-otp" className="block text-sm font-medium">
                    Mã OTP gửi tới email hiện tại
                  </label>
                  <input
                    id="chg-email-old-otp"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={emailOtpOld}
                    onChange={(e) => setEmailOtpOld(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    className="soa-input mt-1.5 font-mono tracking-widest"
                    placeholder="123456"
                  />
                </div>
              )}
              <div>
                <label htmlFor="chg-email-new-otp" className="block text-sm font-medium">
                  Mã OTP gửi tới email mới
                </label>
                <input
                  id="chg-email-new-otp"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={emailOtpNew}
                  onChange={(e) => setEmailOtpNew(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  className="soa-input mt-1.5 font-mono tracking-widest"
                  placeholder="123456"
                />
              </div>
              <div className="flex items-center justify-between text-xs">
                <button
                  type="button"
                  disabled={emailCooldown > 0 || resendEmailMutation.isPending}
                  onClick={() => resendEmailMutation.mutate()}
                  className="font-medium text-primary disabled:text-muted-foreground"
                >
                  {emailCooldown > 0 ? `Gửi lại sau ${emailCooldown}s` : 'Gửi lại mã OTP'}
                </button>
              </div>
              <DialogFooter className="flex flex-wrap gap-2 sm:justify-between">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setEmailChallenge(null)
                    setEmailOtpNew('')
                    setEmailOtpOld('')
                    setEmailErr(null)
                    setEmailInfo(null)
                  }}
                >
                  Quay lại bước 1
                </Button>
                <div className="flex gap-2">
                  <Button type="button" variant="ghost" onClick={() => setEmailDialogOpen(false)}>
                    Hủy
                  </Button>
                  <Button
                    type="submit"
                    disabled={
                      verifyEmailMutation.isPending ||
                      emailOtpNew.length !== 6 ||
                      (Boolean(emailChallenge.oldEmailVerificationRequired) && emailOtpOld.length !== 6)
                    }
                  >
                    {verifyEmailMutation.isPending ? 'Đang xác nhận...' : 'Xác nhận đổi email'}
                  </Button>
                </div>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Account Deletion Dialog */}
      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Xóa tài khoản & ẩn danh hóa dữ liệu</DialogTitle>
            <DialogDescription>
              Hệ thống kiểm tra toàn bộ đơn hàng, khiếu nại, gian hàng và công nợ trước khi cho phép xóa tài khoản.
            </DialogDescription>
          </DialogHeader>

          {eligQuery.isFetching ? (
            <p className="py-4 text-sm text-muted-foreground">Đang kiểm tra điều kiện xóa tài khoản...</p>
          ) : eligError ? (
            <div className="space-y-3 rounded-lg border border-status-danger-border bg-status-danger p-4 text-sm text-status-danger-foreground">
              <div className="flex items-start gap-2">
                <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <p>{eligError}</p>
              </div>
              <Button type="button" size="sm" variant="outline" onClick={() => void eligQuery.refetch()}>
                <RefreshCw className="size-3.5" aria-hidden="true" />
                Thử lại
              </Button>
            </div>
          ) : eligData && !eligData.eligible ? (
            <div className="space-y-3">
              <p className="text-sm font-medium text-status-warning-foreground">
                Bạn chưa thể xóa tài khoản do còn các mục cần hoàn tất:
              </p>
              <ul className="space-y-2">
                {(eligData.blockers ?? []).map((b) => {
                  const safeHref = b.actionUrl ? safeRedirect(b.actionUrl, '/account/profile') : null
                  const showCountSuffix = b.count && !b.message.includes(String(b.count))
                  return (
                    <li
                      key={b.code}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-status-warning-border bg-status-warning px-3 py-2 text-xs text-status-warning-foreground"
                    >
                      <span>
                        {b.message}
                        {showCountSuffix ? ` (${b.count})` : ''}
                      </span>
                      {safeHref && (
                        <Link
                          to={safeHref}
                          onClick={() => setDeleteDialogOpen(false)}
                          className="font-semibold underline"
                        >
                          Xử lý ngay
                        </Link>
                      )}
                    </li>
                  )
                })}
              </ul>
              <DialogFooter>
                <Button type="button" onClick={() => setDeleteDialogOpen(false)}>
                  Đóng
                </Button>
              </DialogFooter>
            </div>
          ) : eligData ? (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                setDelErr(null)
                requestDeletionMutation.mutate()
              }}
              className="space-y-3"
            >
              <p
                className={
                  eligData.graceDays === 0
                    ? 'rounded-md border border-status-danger-border bg-status-danger px-3 py-2 text-xs text-status-danger-foreground'
                    : 'rounded-md border border-status-warning-border bg-status-warning px-3 py-2 text-xs text-status-warning-foreground'
                }
              >
                {eligData.graceDays === 0
                  ? 'Tài khoản sẽ bị xóa và ẩn danh hóa vĩnh viễn ngay lập tức (không có thời gian ân hạn). Hành động này không thể hoàn tác.'
                  : (
                      <>
                        Tài khoản sẽ vào trạng thái chờ xóa trong <strong>{eligData.graceDays} ngày</strong>. Bạn có thể đăng nhập lại trong thời gian này để hủy yêu cầu xóa.
                      </>
                    )}
              </p>

              <div className="grid gap-2.5 rounded-md border border-border bg-muted/30 p-3 text-xs sm:grid-cols-2">
                <div className="space-y-1">
                  <p className="font-semibold text-foreground">Dữ liệu sẽ bị xóa (NĐ 13/2023/NĐ-CP)</p>
                  <ul className="list-disc space-y-0.5 pl-4 text-muted-foreground">
                    <li>Email, SĐT, họ tên và mật khẩu</li>
                    <li>Địa chỉ giao hàng và giỏ hàng</li>
                    <li>Khóa 2FA, mã dự phòng & phiên đăng nhập</li>
                    <li>Danh bạ nhận thông báo & tin báo in-app</li>
                  </ul>
                </div>
                <div className="space-y-1">
                  <p className="font-semibold text-foreground">Dữ liệu giữ ẩn danh theo pháp luật</p>
                  <ul className="list-disc space-y-0.5 pl-4 text-muted-foreground">
                    <li>Đơn hàng & giao dịch đã hoàn tất</li>
                    <li>Khiếu nại và bằng chứng bất biến</li>
                    <li>Đánh giá sản phẩm đã đăng</li>
                    <li>Nhật ký kiểm toán (hiện &quot;Người dùng đã xóa&quot;)</li>
                  </ul>
                </div>
              </div>

              <div>
                <label htmlFor="del-password" className="block text-sm font-medium">
                  Mật khẩu hiện tại
                </label>
                <PasswordInput
                  id="del-password"
                  required
                  autoComplete="current-password"
                  visible={showDelPw}
                  onVisibleChange={setShowDelPw}
                  wrapperClassName="mt-1.5"
                  value={delPassword}
                  onChange={(e) => setDelPassword(e.target.value)}
                />
              </div>
              {user?.mfaEnabled && (
                <div>
                  <label htmlFor="del-mfa" className="block text-sm font-medium">
                    Mã xác thực 2FA
                  </label>
                  <input
                    id="del-mfa"
                    type="text"
                    required
                    value={delMfaCode}
                    onChange={(e) => setDelMfaCode(e.target.value)}
                    placeholder="123456 hoặc XXXX-XXXX"
                    className="soa-input mt-1.5 font-mono"
                  />
                  {user?.mfaMethod === 'EMAIL_OTP' && (
                    <StepUpEmailOtpButton className="mt-2" />
                  )}
                </div>
              )}
              <div>
                <label htmlFor="del-phrase" className="block text-sm font-medium">
                  Nhập chính xác <code className="rounded bg-muted px-1 font-mono">XOA TAI KHOAN</code> để xác nhận
                </label>
                <input
                  id="del-phrase"
                  type="text"
                  required
                  value={delPhrase}
                  onChange={(e) => setDelPhrase(e.target.value)}
                  placeholder="XOA TAI KHOAN"
                  className="soa-input mt-1.5 font-mono"
                />
              </div>
              <div>
                <label htmlFor="del-reason" className="block text-sm font-medium">
                  Lý do (tùy chọn)
                </label>
                <input
                  id="del-reason"
                  type="text"
                  value={delReason}
                  onChange={(e) => setDelReason(e.target.value)}
                  className="soa-input mt-1.5"
                  placeholder="Chia sẻ lý do bạn muốn rời đi"
                />
              </div>
              {delErr && (
                <p role="alert" className="rounded-md border border-status-danger-border bg-status-danger px-3 py-2 text-xs text-status-danger-foreground">
                  {delErr}
                </p>
              )}
              <DialogFooter>
                <Button type="button" variant="ghost" onClick={() => setDeleteDialogOpen(false)}>
                  Hủy
                </Button>
                <Button
                  type="submit"
                  variant="destructive"
                  disabled={
                    requestDeletionMutation.isPending ||
                    !delPassword ||
                    delPhrase.trim() !== 'XOA TAI KHOAN' ||
                    (Boolean(user?.mfaEnabled) && delMfaCode.trim().length < 6)
                  }
                >
                  {requestDeletionMutation.isPending ? 'Đang xử lý...' : 'Xác nhận yêu cầu xóa'}
                </Button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
    </AuthAccountShell>
  )
}
