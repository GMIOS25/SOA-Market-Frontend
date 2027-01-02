import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { postLoginPathFor } from '@/app/redirects'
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
import { AuthAccountShell } from '../components/AuthAccountShell'
import { AuthApiError, apiCancelDeletion, apiLogin, apiResend2FA, apiVerify2FA } from '../api'
import { loginSchema, type LoginFormValues } from '../schemas'
import { clearLockNotice, setAuthSession, useAuthSession } from '../session'

type Pending2FAChallenge = {
  challengeToken: string
  method: 'TOTP' | 'EMAIL_OTP'
}

type PendingDeletionState = {
  recoveryToken: string
  scheduledPurgeAt?: string
  email?: string
}

function formatDateVN(iso?: string): string {
  if (!iso) return '—'
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      timeZone: 'Asia/Ho_Chi_Minh',
    }).format(new Date(iso))
  } catch {
    return iso
  }
}

export function LoginPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const session = useAuthSession()

  const verifiedSuccess = searchParams.get('verified') === '1'
  const resetSuccess = searchParams.get('reset') === '1'
  const emailChangedSuccess = searchParams.get('emailChanged') === '1'
  const passwordChangedSuccess = searchParams.get('passwordChanged') === '1'
  const deletionRequestedSuccess = searchParams.get('deletionRequested') === '1'
  const deletionCompletedSuccess = searchParams.get('deletionCompleted') === '1'

  const [bannerError, setBannerError] = useState<string | null>(null)
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null)
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null)
  const [showPassword, setShowPassword] = useState(false)

  // Step-2 2FA state
  const [challenge, setChallenge] = useState<Pending2FAChallenge | null>(null)
  const [mfaCode, setMfaCode] = useState('')
  const [useBackupCode, setUseBackupCode] = useState(false)
  const [verifying2FA, setVerifying2FA] = useState(false)
  const [resendCooldown, setResendCooldown] = useState(0)
  const [resending2FA, setResending2FA] = useState(false)
  const [remainingAttempts, setRemainingAttempts] = useState<number | null>(null)

  // Pending deletion recovery dialog state
  const [pendingDeletion, setPendingDeletion] = useState<PendingDeletionState | null>(null)
  const [cancellingDeletion, setCancellingDeletion] = useState(false)
  const [cancelDeletionError, setCancelDeletionError] = useState<string | null>(null)

  useEffect(() => {
    if (resendCooldown <= 0) return
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [resendCooldown])

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  })

  const finishAuthResult = (res: {
    accessToken?: string
    refreshToken?: string
    user?: Parameters<typeof setAuthSession>[0]['user']
    mfaRequired?: boolean
    challengeToken?: string
    mfaMethod?: string
    mfaSetupRequired?: boolean
    pendingDeletion?: boolean
    scheduledPurgeAt?: string
    recoveryToken?: string
  }) => {
    if (res.mfaRequired && res.challengeToken) {
      const method = res.mfaMethod === 'EMAIL_OTP' ? 'EMAIL_OTP' : 'TOTP'
      setChallenge({ challengeToken: res.challengeToken, method })
      setMfaCode('')
      setUseBackupCode(false)
      setRemainingAttempts(null)
      if (method === 'EMAIL_OTP') setResendCooldown(60)
      return
    }
    if (res.pendingDeletion && res.recoveryToken) {
      setChallenge(null)
      setRemainingAttempts(null)
      setResendCooldown(0)
      setCancelDeletionError(null)
      setPendingDeletion({
        recoveryToken: res.recoveryToken,
        scheduledPurgeAt: res.scheduledPurgeAt,
        email: res.user?.email,
      })
      return
    }
    if (res.accessToken && res.refreshToken) {
      setAuthSession({
        accessToken: res.accessToken,
        refreshToken: res.refreshToken,
        user: res.user ?? null,
        mfaSetupRequired: Boolean(res.mfaSetupRequired),
      })
      if (res.mfaSetupRequired) {
        void navigate('/account/security?setup=required', { replace: true })
        return
      }
      void navigate(postLoginPathFor(res.user, searchParams.get('redirect')), { replace: true })
    }
  }

  const onSubmit = async (values: LoginFormValues) => {
    setBannerError(null)
    setBannerSuccess(null)
    setUnverifiedEmail(null)
    clearLockNotice()

    try {
      const res = await apiLogin({
        email: values.email,
        password: values.password,
      })
      finishAuthResult(res)
    } catch (err) {
      if (err instanceof AuthApiError) {
        if (err.parsed.code === 'EMAIL_NOT_VERIFIED') {
          setUnverifiedEmail(values.email)
        }
        setBannerError(
          err.parsed.retryAfterSeconds
            ? `${err.parsed.message} (Thử lại sau ${err.parsed.retryAfterSeconds} giây)`
            : err.parsed.message,
        )
        return
      }
      setBannerError('Không thể đăng nhập lúc này. Vui lòng thử lại sau.')
    } finally {
      setShowPassword(false)
    }
  }

  const onSubmit2FA = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!challenge) return
    setBannerError(null)
    setVerifying2FA(true)
    try {
      const method = useBackupCode ? 'BACKUP_CODE' : challenge.method
      const res = await apiVerify2FA({
        challengeToken: challenge.challengeToken,
        code: mfaCode.trim(),
        method,
      })
      finishAuthResult(res)
    } catch (err) {
      if (err instanceof AuthApiError) {
        if (
          err.parsed.code === 'MFA_CHALLENGE_LOCKED' ||
          err.parsed.code === 'MFA_CHALLENGE_INVALIDATED' ||
          err.parsed.code === 'MFA_CHALLENGE_EXPIRED' ||
          err.parsed.code === 'MFA_CHALLENGE_INVALID'
        ) {
          setChallenge(null)
          setResendCooldown(0)
          setRemainingAttempts(null)
          setBannerSuccess(null)
        } else if (err.parsed.code === 'INVALID_MFA_CODE') {
          const detail = err.parsed.details.find((d) => d.field === 'remainingAttempts')
          const parsedLeft = detail ? Number.parseInt(detail.reason, 10) : Number.NaN
          if (Number.isFinite(parsedLeft) && parsedLeft >= 0) {
            setRemainingAttempts(parsedLeft)
          }
        }
        setBannerError(err.parsed.message)
      } else {
        setBannerError('Xác thực 2FA thất bại. Vui lòng thử lại.')
      }
    } finally {
      setVerifying2FA(false)
    }
  }

  const handleResend2FA = async () => {
    if (!challenge || resendCooldown > 0) return
    setBannerError(null)
    setResending2FA(true)
    try {
      await apiResend2FA({ challengeToken: challenge.challengeToken })
      setResendCooldown(60)
      setBannerSuccess('Đã gửi lại mã xác thực 2FA tới email của bạn.')
    } catch (err) {
      if (err instanceof AuthApiError) {
        if (err.parsed.retryAfterSeconds) setResendCooldown(err.parsed.retryAfterSeconds)
        setBannerError(err.parsed.message)
      } else {
        setBannerError('Không thể gửi lại mã 2FA lúc này.')
      }
    } finally {
      setResending2FA(false)
    }
  }

  const handleCancelDeletion = async () => {
    if (!pendingDeletion) return
    setCancellingDeletion(true)
    setCancelDeletionError(null)
    try {
      await apiCancelDeletion(pendingDeletion.recoveryToken)
      setPendingDeletion(null)
      setCancelDeletionError(null)
      setBannerSuccess('Đã hủy yêu cầu xóa và khôi phục tài khoản! Vui lòng đăng nhập lại.')
    } catch (err) {
      setCancelDeletionError(
        err instanceof AuthApiError
          ? err.parsed.message
          : 'Không thể hủy yêu cầu xóa tài khoản lúc này.',
      )
    } finally {
      setCancellingDeletion(false)
    }
  }

  return (
    <AuthAccountShell>
      <div className="mx-auto my-2 max-w-[440px] rounded-lg border border-border bg-card p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_16px_40px_-20px_rgba(15,23,42,0.14)] sm:my-6 sm:p-8">
        <div className="mb-5">
          <img src="/images/logo-lockup.png" alt="" className="mb-4 h-9 w-auto object-contain" />
          <h1 className="text-2xl font-bold tracking-[-0.02em] text-foreground">
            {challenge ? 'Xác thực 2 bước (2FA)' : t('authProfile.login.title')}
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            {challenge
              ? useBackupCode
                ? 'Nhập một mã dự phòng gồm 8 ký tự (XXXX-XXXX).'
                : challenge.method === 'EMAIL_OTP'
                  ? 'Nhập mã xác thực 6 chữ số đã gửi về email của bạn.'
                  : 'Nhập mã 6 chữ số từ ứng dụng xác thực của bạn.'
              : t('authProfile.login.subtitle')}
          </p>
        </div>

        {session.lockNotice && (
          <div
            role="alert"
            className="mt-4 rounded-md border border-status-danger-border bg-status-danger px-3 py-2 text-sm font-medium text-status-danger-foreground"
          >
            {session.lockNotice}
          </div>
        )}

        {verifiedSuccess && (
          <div className="mt-4 rounded-md border border-status-success-border bg-status-success px-3 py-2 text-sm text-status-success-foreground">
            Kích hoạt tài khoản thành công! Vui lòng đăng nhập.
          </div>
        )}

        {resetSuccess && (
          <div className="mt-4 rounded-md border border-status-success-border bg-status-success px-3 py-2 text-sm text-status-success-foreground">
            Đặt lại mật khẩu thành công! Vui lòng đăng nhập bằng mật khẩu mới.
          </div>
        )}

        {emailChangedSuccess && (
          <div className="mt-4 rounded-md border border-status-success-border bg-status-success px-3 py-2 text-sm text-status-success-foreground">
            Đổi email thành công! Các phiên cũ đã bị thu hồi, vui lòng đăng nhập bằng email mới.
          </div>
        )}

        {passwordChangedSuccess && (
          <div className="mt-4 rounded-md border border-status-success-border bg-status-success px-3 py-2 text-sm text-status-success-foreground">
            Đổi mật khẩu thành công! Các phiên cũ đã bị thu hồi, vui lòng đăng nhập bằng mật khẩu mới.
          </div>
        )}

        {deletionRequestedSuccess && (
          <div className="mt-4 rounded-md border border-status-warning-border bg-status-warning px-3 py-2 text-sm text-status-warning-foreground">
            Tài khoản đã chuyển sang trạng thái chờ xóa. Bạn có thể đăng nhập lại trong thời gian ân hạn để khôi phục.
          </div>
        )}

        {deletionCompletedSuccess && (
          <div className="mt-4 rounded-md border border-status-info-border bg-status-info px-3 py-2 text-sm text-status-info-foreground">
            Tài khoản đã được xóa và ẩn danh hóa vĩnh viễn theo Nghị định 13/2023/NĐ-CP.
          </div>
        )}

        {bannerSuccess && (
          <div
            role="status"
            className="mt-4 rounded-md border border-status-success-border bg-status-success px-3 py-2 text-sm text-status-success-foreground"
          >
            {bannerSuccess}
          </div>
        )}

        {bannerError && (
          <div
            role="alert"
            className="mt-4 rounded-md border border-status-danger-border bg-status-danger px-3 py-2 text-sm text-status-danger-foreground"
          >
            <p>{bannerError}</p>
            {unverifiedEmail && (
              <Link
                to={`/verify-otp?email=${encodeURIComponent(unverifiedEmail)}`}
                className="mt-1 inline-block font-semibold underline"
              >
                Đi tới trang xác thực OTP ngay
              </Link>
            )}
          </div>
        )}

        {challenge ? (
          <form onSubmit={(e) => void onSubmit2FA(e)} className="mt-5 space-y-4" noValidate>
            {remainingAttempts !== null && (
              <div
                role="status"
                className="rounded-md border border-status-warning-border bg-status-warning px-3 py-2 text-xs font-medium text-status-warning-foreground"
              >
                Còn <strong>{remainingAttempts}</strong> lần thử trước khi phiên xác thực bị hủy.
              </div>
            )}

            <div>
              <label htmlFor="login-mfa-code" className="block text-sm font-medium text-foreground">
                {useBackupCode ? 'Mã dự phòng' : 'Mã xác thực 2FA'}
              </label>
              <input
                id="login-mfa-code"
                type="text"
                autoComplete="one-time-code"
                inputMode={useBackupCode ? 'text' : 'numeric'}
                maxLength={useBackupCode ? 16 : 6}
                value={mfaCode}
                onChange={(e) =>
                  setMfaCode(
                    useBackupCode
                      ? e.target.value
                      : e.target.value.replace(/\D/g, '').slice(0, 6),
                  )
                }
                placeholder={useBackupCode ? 'XXXX-XXXX' : '123456'}
                className="soa-input mt-1.5 font-mono tracking-widest"
              />
            </div>

            <Button
              type="submit"
              variant="cta"
              size="cta"
              disabled={verifying2FA || (useBackupCode ? mfaCode.trim().length < 6 : mfaCode.trim().length !== 6)}
              className="w-full"
            >
              {verifying2FA ? 'Đang xác minh...' : 'Xác nhận đăng nhập'}
            </Button>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  setUseBackupCode((prev) => !prev)
                  setMfaCode('')
                }}
                className="soa-link font-medium text-primary"
              >
                {useBackupCode ? 'Dùng mã 6 chữ số' : 'Dùng mã dự phòng'}
              </button>

              {challenge.method === 'EMAIL_OTP' && !useBackupCode && (
                <button
                  type="button"
                  disabled={resendCooldown > 0 || resending2FA}
                  onClick={() => void handleResend2FA()}
                  className="font-medium text-primary disabled:text-muted-foreground"
                >
                  {resendCooldown > 0 ? `Gửi lại sau ${resendCooldown}s` : 'Gửi lại mã OTP'}
                </button>
              )}
            </div>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="w-full"
              onClick={() => {
                setChallenge(null)
                setMfaCode('')
                setResendCooldown(0)
                setRemainingAttempts(null)
                setBannerSuccess(null)
                setBannerError(null)
              }}
            >
              Quay lại đăng nhập
            </Button>
          </form>
        ) : (
          <form onSubmit={(e) => void handleSubmit(onSubmit)(e)} className="mt-5 space-y-4" noValidate>
            <div>
              <label htmlFor="login-email" className="block text-sm font-medium text-foreground">
                Email
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                aria-invalid={Boolean(errors.email)}
                {...register('email')}
                className="soa-input mt-1.5"
                placeholder="ban@example.com"
              />
              {errors.email && (
                <p className="mt-1 text-xs text-status-danger-foreground">{errors.email.message}</p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="login-password" className="block text-sm font-medium text-foreground">
                  Mật khẩu
                </label>
                <Link to="/forgot-password" className="soa-link text-xs font-medium text-primary">
                  {t('authProfile.login.forgotLink')}
                </Link>
              </div>
              <PasswordInput
                id="login-password"
                autoComplete="current-password"
                aria-invalid={Boolean(errors.password)}
                visible={showPassword}
                onVisibleChange={setShowPassword}
                wrapperClassName="mt-1.5"
                {...register('password')}
              />
              {errors.password && (
                <p className="mt-1 text-xs text-status-danger-foreground">{errors.password.message}</p>
              )}
            </div>

            <Button type="submit" variant="cta" size="cta" disabled={isSubmitting} className="w-full">
              {isSubmitting ? t('authProfile.login.submitting') : t('authProfile.login.submit')}
            </Button>
          </form>
        )}

        <p className="mt-6 border-t border-border pt-4 text-center text-sm text-muted-foreground">
          {t('authProfile.login.noAccount')}{' '}
          <Link to="/register" className="soa-link font-medium text-primary">
            {t('authProfile.nav.register')}
          </Link>
        </p>
      </div>

      {/* Pending Deletion Recovery Dialog */}
      <Dialog
        open={Boolean(pendingDeletion)}
        onOpenChange={(open) => {
          if (!open) {
            setPendingDeletion(null)
            setCancelDeletionError(null)
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Tài khoản đang chờ xóa</DialogTitle>
            <DialogDescription>
              Tài khoản {pendingDeletion?.email ?? ''} sẽ bị xóa và ẩn danh hóa vĩnh viễn vào ngày{' '}
              <strong className="text-foreground">
                {formatDateVN(pendingDeletion?.scheduledPurgeAt)}
              </strong>
              . Bạn có muốn hủy yêu cầu xóa để khôi phục ngay không?
            </DialogDescription>
          </DialogHeader>
          {cancelDeletionError && (
            <p
              role="alert"
              className="rounded-md border border-status-danger-border bg-status-danger px-3 py-2 text-xs text-status-danger-foreground"
            >
              {cancelDeletionError}
            </p>
          )}
          <DialogFooter className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setPendingDeletion(null)
                setCancelDeletionError(null)
              }}
            >
              Để sau
            </Button>
            <Button
              type="button"
              disabled={cancellingDeletion}
              onClick={() => void handleCancelDeletion()}
            >
              {cancellingDeletion
                ? 'Đang khôi phục...'
                : 'Hủy yêu cầu xóa & khôi phục tài khoản'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AuthAccountShell>
  )
}
