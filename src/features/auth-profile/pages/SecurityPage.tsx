import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Copy, Download, KeyRound, Mail, RefreshCw, ShieldAlert, ShieldCheck, ShieldOff } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import { postLoginPathFor } from '@/app/redirects'
import { ServiceFallbackBanner } from '@/components/shared'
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
import { Skeleton } from '@/components/ui/skeleton'
import { formatDateTime } from '@/lib/format'
import { AuthAccountShell } from '../components/AuthAccountShell'
import { LocalQrCode } from '../components/LocalQrCode'
import { StepUpEmailOtpButton } from '../components/StepUpEmailOtpButton'
import {
  AuthApiError,
  apiConfirm2FA,
  apiDisable2FA,
  apiGet2FAStatus,
  apiRegenerateBackupCodes,
  apiSetup2FA,
} from '../api'
import { setAuthSession, setMfaSetupRequired, useAuthSession } from '../session'

type ActiveSetup = {
  setupId?: string
  method: 'TOTP' | 'EMAIL_OTP'
  secret?: string
  otpauthUrl?: string
  expiresAt: string
}

export function SecurityPage() {
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()
  const session = useAuthSession()
  const setupParamRequired = searchParams.get('setup') === 'required'
  const copyTimerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current)
    }
  }, [])

  const statusQuery = useQuery({
    queryKey: ['auth', '2fa-status'],
    queryFn: apiGet2FAStatus,
    enabled: Boolean(session.accessToken),
  })

  const [activeSetup, setActiveSetup] = useState<ActiveSetup | null>(null)
  const [verifyCode, setVerifyCode] = useState('')
  const [notice, setNotice] = useState<string | null>(null)
  const [completedMandatorySetup, setCompletedMandatorySetup] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [copiedSecret, setCopiedSecret] = useState(false)

  const [backupCodesModal, setBackupCodesModal] = useState<string[] | null>(null)
  const [copiedAllCodes, setCopiedAllCodes] = useState(false)

  const [stepUpDialog, setStepUpDialog] = useState<'disable' | 'regenerate' | 'resetup-TOTP' | 'resetup-EMAIL_OTP' | null>(null)
  const [stepUpPassword, setStepUpPassword] = useState('')
  const [stepUpMfaCode, setStepUpMfaCode] = useState('')
  const [stepUpErr, setStepUpErr] = useState<string | null>(null)
  const [showStepUpPassword, setShowStepUpPassword] = useState(false)

  const setupMutation = useMutation({
    mutationFn: (vars: { method: 'TOTP' | 'EMAIL_OTP'; currentPassword?: string; mfaCode?: string }) =>
      apiSetup2FA(vars),
    onSuccess: (res) => {
      setStepUpDialog(null)
      setStepUpPassword('')
      setStepUpMfaCode('')
      setStepUpErr(null)
      setShowStepUpPassword(false)
      setErrorMsg(null)
      setNotice(null)
      setVerifyCode('')
      setActiveSetup({
        setupId: res.setupId,
        method: res.method === 'EMAIL_OTP' ? 'EMAIL_OTP' : 'TOTP',
        secret: res.secret,
        otpauthUrl: res.otpauthUrl,
        expiresAt: res.expiresAt,
      })
    },
    onError: (err) => {
      const msg = err instanceof AuthApiError ? err.parsed.message : 'Không thể khởi tạo thiết lập 2FA.'
      if (stepUpDialog === 'resetup-TOTP' || stepUpDialog === 'resetup-EMAIL_OTP') {
        setStepUpErr(msg)
      } else {
        setErrorMsg(msg)
      }
    },
    onSettled: () => {
      setShowStepUpPassword(false)
    },
  })

  const confirmMutation = useMutation({
    mutationFn: () =>
      apiConfirm2FA({
        setupId: activeSetup?.setupId,
        method: activeSetup?.method,
        code: verifyCode.trim(),
      }),
    onSuccess: (res) => {
      const wasMandatoryFlow = setupParamRequired || session.mfaSetupRequired
      setErrorMsg(null)
      setActiveSetup(null)
      setVerifyCode('')
      if (res.accessToken && res.refreshToken) {
        setAuthSession({
          accessToken: res.accessToken,
          refreshToken: res.refreshToken,
          user: res.user ?? session.user,
          mfaSetupRequired: false,
        })
      } else {
        setMfaSetupRequired(false)
      }
      if (wasMandatoryFlow) {
        setCompletedMandatorySetup(true)
        setSearchParams({}, { replace: true })
      }
      setBackupCodesModal(res.backupCodes ?? [])
      setNotice('Đã kích hoạt xác thực 2 bước (2FA). Vui lòng lưu lại mã dự phòng ngay.')
      void queryClient.invalidateQueries({ queryKey: ['auth', '2fa-status'] })
      void queryClient.invalidateQueries({ queryKey: ['auth', 'me'] })
    },
    onError: (err) => {
      setErrorMsg(err instanceof AuthApiError ? err.parsed.message : 'Xác nhận mã 2FA thất bại.')
    },
  })

  const disableMutation = useMutation({
    mutationFn: () =>
      apiDisable2FA({
        currentPassword: stepUpPassword,
        mfaCode: stepUpMfaCode.trim(),
      }),
    onSuccess: () => {
      setStepUpDialog(null)
      setStepUpPassword('')
      setStepUpMfaCode('')
      setStepUpErr(null)
      setNotice('Đã tắt xác thực 2 bước (2FA).')
      void queryClient.invalidateQueries({ queryKey: ['auth', '2fa-status'] })
      void queryClient.invalidateQueries({ queryKey: ['auth', 'me'] })
    },
    onError: (err) => {
      setStepUpErr(err instanceof AuthApiError ? err.parsed.message : 'Không thể tắt 2FA.')
    },
    onSettled: () => {
      setShowStepUpPassword(false)
    },
  })

  const regenMutation = useMutation({
    mutationFn: () =>
      apiRegenerateBackupCodes({
        currentPassword: stepUpPassword,
        mfaCode: stepUpMfaCode.trim(),
      }),
    onSuccess: (res) => {
      setStepUpDialog(null)
      setStepUpPassword('')
      setStepUpMfaCode('')
      setStepUpErr(null)
      setBackupCodesModal(res.backupCodes ?? [])
      setNotice('Đã tạo lại 10 mã dự phòng mới. Các mã cũ đã bị vô hiệu hóa.')
      void queryClient.invalidateQueries({ queryKey: ['auth', '2fa-status'] })
    },
    onError: (err) => {
      setStepUpErr(err instanceof AuthApiError ? err.parsed.message : 'Không thể tạo lại mã dự phòng.')
    },
    onSettled: () => {
      setShowStepUpPassword(false)
    },
  })

  const status = statusQuery.data
  const showMandatoryBanner = Boolean((status?.mandatory && !status.enabled) || setupParamRequired || session.mfaSetupRequired)

  const handleCopy = async (text: string, onDone: () => void) => {
    try {
      await navigator.clipboard.writeText(text)
      onDone()
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current)
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedSecret(false)
        setCopiedAllCodes(false)
        copyTimerRef.current = null
      }, 2000)
    } catch {
      setErrorMsg('Không thể sao chép vào bộ nhớ tạm. Vui lòng bôi đen và sao chép thủ công.')
    }
  }

  const handleDownloadCodes = (codes: string[]) => {
    const content = [
      'SOA-Market — Mã dự phòng xác thực 2 bước (2FA)',
      'Mỗi mã chỉ sử dụng được MỘT lần. Vui lòng lưu giữ an toàn.',
      '',
      ...codes,
    ].join('\n')
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'soa-market-2fa-backup-codes.txt'
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  }

  const openStepUp = (kind: 'disable' | 'regenerate' | 'resetup-TOTP' | 'resetup-EMAIL_OTP') => {
    setStepUpPassword('')
    setStepUpMfaCode('')
    setStepUpErr(null)
    setShowStepUpPassword(false)
    setStepUpDialog(kind)
  }

  const handleChooseMethod = (method: 'TOTP' | 'EMAIL_OTP') => {
    if (status?.enabled) {
      openStepUp(method === 'EMAIL_OTP' ? 'resetup-EMAIL_OTP' : 'resetup-TOTP')
      return
    }
    setupMutation.mutate({ method })
  }

  const isResetupDialog = stepUpDialog === 'resetup-TOTP' || stepUpDialog === 'resetup-EMAIL_OTP'

  return (
    <AuthAccountShell
      title="Bảo mật & Xác thực 2 bước (2FA)"
      subtitle="Tăng cường bảo vệ tài khoản bằng ứng dụng xác thực (TOTP), Email OTP và bộ mã dự phòng dùng một lần."
    >
      {showMandatoryBanner && !status?.enabled && (
        <div
          role="alert"
          className="mb-6 flex items-start gap-3 rounded-lg border border-status-warning-border bg-status-warning p-4 text-sm text-status-warning-foreground"
        >
          <ShieldAlert className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">Bắt buộc thiết lập xác thực 2 bước (2FA)</p>
            <p className="mt-1 text-xs leading-relaxed">
              Vai trò của bạn yêu cầu bật 2FA theo chính sách bảo mật nền tảng (PRM-22). Vui lòng hoàn tất thiết lập bên dưới để tiếp tục sử dụng các tính năng khác.
            </p>
          </div>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-status-success-border bg-status-success px-4 py-3 text-sm text-status-success-foreground"
        >
          <span>{notice}</span>
          {completedMandatorySetup && (
            <Button asChild size="sm" variant="outline">
              <Link to={postLoginPathFor(session.user, null)}>Tiếp tục vào hệ thống</Link>
            </Button>
          )}
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="mb-4 rounded-lg border border-status-danger-border bg-status-danger px-4 py-3 text-sm text-status-danger-foreground"
        >
          {errorMsg}
        </div>
      )}

      {statusQuery.isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-32 w-full rounded-lg" />
          <Skeleton className="h-48 w-full rounded-lg" />
        </div>
      ) : statusQuery.isError && !statusQuery.data ? (
        <ServiceFallbackBanner
          message="Không thể tải trạng thái bảo mật 2FA lúc này."
          onRetry={() => void statusQuery.refetch()}
          isRetrying={statusQuery.isFetching}
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="soa-surface p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3 border-b border-border pb-4">
              <div className="flex items-center gap-2.5">
                {status?.enabled ? (
                  <ShieldCheck className="size-6 text-status-success-foreground" aria-hidden="true" />
                ) : (
                  <ShieldOff className="size-6 text-muted-foreground" aria-hidden="true" />
                )}
                <div>
                  <h2 className="text-lg font-semibold">Trạng thái xác thực 2 bước</h2>
                  <p className="text-xs text-muted-foreground">
                    {status?.enabled
                      ? `Phương thức chính: ${status.primaryMethod === 'EMAIL_OTP' ? 'Email OTP' : 'Ứng dụng xác thực (TOTP)'}`
                      : 'Tài khoản chưa bật lớp bảo vệ thứ hai.'}
                  </p>
                </div>
              </div>
              <span
                className={
                  status?.enabled
                    ? 'rounded-full border border-status-success-border bg-status-success px-2.5 py-0.5 text-xs font-medium text-status-success-foreground'
                    : 'rounded-full border border-status-neutral-border bg-status-neutral px-2.5 py-0.5 text-xs font-medium text-status-neutral-foreground'
                }
              >
                {status?.enabled ? 'Đã bật' : 'Chưa bật'}
              </span>
            </div>

            <dl className="mt-4 space-y-2.5 text-sm">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-muted-foreground">Chính sách vai trò</dt>
                <dd>
                  {status?.mandatory ? (
                    <span className="rounded-full border border-status-warning-border bg-status-warning px-2.5 py-0.5 text-xs font-medium text-status-warning-foreground">
                      Bắt buộc (PRM-22)
                    </span>
                  ) : (
                    <span className="font-medium">Tùy chọn</span>
                  )}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-muted-foreground">Mã dự phòng còn lại</dt>
                <dd className="font-mono font-medium tabular-nums">
                  {status?.enabled ? `${status.backupCodesRemaining} / 10` : '—'}
                </dd>
              </div>
              {status?.setupCompletedAt && (
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-muted-foreground">Kích hoạt lúc</dt>
                  <dd className="text-xs tabular-nums">{formatDateTime(status.setupCompletedAt)}</dd>
                </div>
              )}
            </dl>

            {status?.enabled && (
              <div className="mt-6 flex flex-wrap gap-2.5 border-t border-border pt-4">
                <Button type="button" variant="outline" onClick={() => openStepUp('regenerate')}>
                  <RefreshCw className="size-4" aria-hidden="true" />
                  Tạo lại mã dự phòng
                </Button>
                <Button
                  type="button"
                  variant="destructive-outline"
                  disabled={status.mandatory}
                  onClick={() => openStepUp('disable')}
                  title={status.mandatory ? 'Vai trò bắt buộc bật 2FA theo PRM-22' : undefined}
                >
                  Tắt 2FA
                </Button>
                {status.mandatory && (
                  <p className="w-full text-xs text-muted-foreground">
                    Vai trò của bạn bắt buộc bật 2FA (PRM-22) và không thể tắt.
                  </p>
                )}
              </div>
            )}
          </section>

          <section className="soa-surface p-5 sm:p-6">
            <h2 className="border-b border-border pb-4 text-lg font-semibold">
              {status?.enabled ? 'Thiết lập lại phương thức 2FA' : 'Bật xác thực 2 bước (2FA)'}
            </h2>

            {!activeSetup ? (
              <div className="mt-5 space-y-3">
                <button
                  type="button"
                  disabled={setupMutation.isPending}
                  onClick={() => handleChooseMethod('TOTP')}
                  className="flex w-full items-start gap-3 rounded-lg border border-border bg-background p-4 text-left transition-colors hover:border-primary/60 hover:bg-muted/40 disabled:opacity-60"
                >
                  <KeyRound className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
                  <div>
                    <p className="font-semibold text-foreground">Ứng dụng xác thực (TOTP) — Khuyên dùng</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Quét mã QR bằng Google Authenticator, Microsoft Authenticator, Authy hoặc 1Password.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={setupMutation.isPending}
                  onClick={() => handleChooseMethod('EMAIL_OTP')}
                  className="flex w-full items-start gap-3 rounded-lg border border-border bg-background p-4 text-left transition-colors hover:border-primary/60 hover:bg-muted/40 disabled:opacity-60"
                >
                  <Mail className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
                  <div>
                    <p className="font-semibold text-foreground">Mã OTP qua Email</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Nhận mã xác nhận 6 chữ số gửi về địa chỉ email đã xác thực của bạn mỗi lần đăng nhập.
                    </p>
                  </div>
                </button>
              </div>
            ) : (
              <div className="mt-5 space-y-4">
                {activeSetup.method === 'TOTP' && activeSetup.otpauthUrl && (
                  <div className="space-y-3 rounded-lg border border-border bg-background p-4 text-center">
                    <p className="text-xs text-muted-foreground">
                      Quét mã QR bằng ứng dụng xác thực của bạn (mã QR được sinh cục bộ trên trình duyệt):
                    </p>
                    <div className="flex justify-center">
                      <LocalQrCode value={activeSetup.otpauthUrl} />
                    </div>
                    {activeSetup.secret && (
                      <div className="space-y-1 text-left">
                        <p className="text-xs font-medium text-muted-foreground">Hoặc nhập khóa thủ công:</p>
                        <div className="flex items-center gap-2">
                          <code className="flex-1 overflow-x-auto rounded border border-border bg-muted px-2.5 py-1.5 font-mono text-xs break-all">
                            {activeSetup.secret}
                          </code>
                          <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            onClick={() => void handleCopy(activeSetup.secret!, () => setCopiedSecret(true))}
                          >
                            <Copy className="size-3.5" aria-hidden="true" />
                            {copiedSecret ? 'Đã chép' : 'Sao chép'}
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {activeSetup.method === 'EMAIL_OTP' && (
                  <p className="rounded-lg border border-status-info-border bg-status-info p-3 text-xs text-status-info-foreground">
                    Chúng tôi đã gửi mã xác thực 6 chữ số tới email tài khoản của bạn.
                  </p>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    confirmMutation.mutate()
                  }}
                  className="space-y-3"
                >
                  <div>
                    <label htmlFor="mfa-setup-code" className="block text-sm font-medium text-foreground">
                      Nhập mã 6 chữ số để xác nhận kích hoạt
                    </label>
                    <input
                      id="mfa-setup-code"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      value={verifyCode}
                      onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="123456"
                      className="soa-input mt-1.5 font-mono tracking-widest"
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="submit"
                      disabled={confirmMutation.isPending || verifyCode.trim().length !== 6}
                    >
                      {confirmMutation.isPending ? 'Đang xác nhận...' : 'Xác nhận & Kích hoạt 2FA'}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => {
                        setActiveSetup(null)
                        setVerifyCode('')
                      }}
                    >
                      Hủy
                    </Button>
                  </div>
                </form>
              </div>
            )}
          </section>
        </div>
      )}

      {/* One-time Backup Codes Dialog */}
      <Dialog
        open={backupCodesModal !== null}
        onOpenChange={(open) => {
          if (!open) setBackupCodesModal(null)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Mã dự phòng 2FA (chỉ hiển thị một lần)</DialogTitle>
            <DialogDescription>
              Lưu lại 10 mã này ở nơi an toàn. Mỗi mã chỉ dùng được một lần khi bạn không thể truy cập thiết bị xác thực.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-2 rounded-lg border border-border bg-muted/40 p-3 font-mono text-sm">
            {(backupCodesModal ?? []).map((code) => (
              <div key={code} className="rounded border border-border bg-card px-2.5 py-1.5 text-center select-all">
                {code}
              </div>
            ))}
          </div>
          <DialogFooter className="flex flex-wrap gap-2 sm:justify-between">
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  void handleCopy((backupCodesModal ?? []).join('\n'), () => setCopiedAllCodes(true))
                }
              >
                <Copy className="size-4" aria-hidden="true" />
                {copiedAllCodes ? 'Đã sao chép' : 'Sao chép tất cả'}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleDownloadCodes(backupCodesModal ?? [])}
              >
                <Download className="size-4" aria-hidden="true" />
                Tải xuống (.txt)
              </Button>
            </div>
            <Button type="button" size="sm" onClick={() => setBackupCodesModal(null)}>
              Tôi đã lưu mã
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Step-up Dialog for Disable / Regenerate / Re-setup */}
      <Dialog
        open={stepUpDialog !== null}
        onOpenChange={(open) => {
          if (!open) {
            setStepUpDialog(null)
            setShowStepUpPassword(false)
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {stepUpDialog === 'disable'
                ? 'Tắt xác thực 2 bước (2FA)'
                : isResetupDialog
                  ? 'Xác minh để thiết lập lại 2FA'
                  : 'Tạo lại bộ mã dự phòng 2FA'}
            </DialogTitle>
            <DialogDescription>
              {stepUpDialog === 'disable'
                ? 'Vui lòng nhập mật khẩu hiện tại và mã 2FA (hoặc mã dự phòng) để xác nhận tắt bảo vệ.'
                : isResetupDialog
                  ? 'Vui lòng xác minh mật khẩu hiện tại và mã 2FA đang hoạt động trước khi thay đổi phương thức bảo vệ.'
                  : 'Bộ 10 mã dự phòng cũ sẽ bị vô hiệu hóa ngay khi tạo bộ mã mới.'}
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              setStepUpErr(null)
              if (stepUpDialog === 'disable') {
                disableMutation.mutate()
              } else if (isResetupDialog) {
                setupMutation.mutate({
                  method: stepUpDialog === 'resetup-EMAIL_OTP' ? 'EMAIL_OTP' : 'TOTP',
                  currentPassword: stepUpPassword,
                  mfaCode: stepUpMfaCode.trim(),
                })
              } else {
                regenMutation.mutate()
              }
            }}
            className="space-y-4"
          >
            <div>
              <label htmlFor="stepup-pw" className="block text-sm font-medium">
                Mật khẩu hiện tại
              </label>
              <PasswordInput
                id="stepup-pw"
                autoComplete="current-password"
                visible={showStepUpPassword}
                onVisibleChange={setShowStepUpPassword}
                wrapperClassName="mt-1.5"
                value={stepUpPassword}
                onChange={(e) => setStepUpPassword(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="stepup-mfa" className="block text-sm font-medium">
                Mã 2FA hoặc mã dự phòng
              </label>
              <input
                id="stepup-mfa"
                type="text"
                autoComplete="one-time-code"
                value={stepUpMfaCode}
                onChange={(e) => setStepUpMfaCode(e.target.value)}
                placeholder="123456 hoặc XXXX-XXXX"
                className="soa-input mt-1.5 font-mono"
              />
              {status?.primaryMethod === 'EMAIL_OTP' && (
                <StepUpEmailOtpButton className="mt-2" />
              )}
            </div>
            {stepUpErr && (
              <p role="alert" className="rounded-md border border-status-danger-border bg-status-danger px-3 py-2 text-xs text-status-danger-foreground">
                {stepUpErr}
              </p>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setStepUpDialog(null)
                  setShowStepUpPassword(false)
                }}
              >
                Hủy
              </Button>
              <Button
                type="submit"
                variant={stepUpDialog === 'disable' ? 'destructive' : 'default'}
                disabled={
                  !stepUpPassword ||
                  stepUpMfaCode.trim().length < 6 ||
                  disableMutation.isPending ||
                  regenMutation.isPending ||
                  setupMutation.isPending
                }
              >
                {stepUpDialog === 'disable'
                  ? 'Xác nhận tắt 2FA'
                  : isResetupDialog
                    ? 'Tiếp tục thiết lập'
                    : 'Tạo lại mã'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </AuthAccountShell>
  )
}
