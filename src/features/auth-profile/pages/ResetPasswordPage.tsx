import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Button } from '@/components/ui/button'
import { PasswordInput } from '@/components/ui/password-input'
import { AuthAccountShell } from '../components/AuthAccountShell'
import { AuthApiError, apiResetPassword } from '../api'
import { resetPasswordSchema, type ResetPasswordFormValues } from '../schemas'

export function ResetPasswordPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const tokenParam = searchParams.get('token') ?? ''
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [showNewPassword, setShowNewPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordFormValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: {
      token: tokenParam,
      newPassword: '',
      confirmPassword: '',
    },
  })

  const onSubmit = async (values: ResetPasswordFormValues) => {
    setErrorMsg(null)
    try {
      await apiResetPassword({
        token: values.token,
        newPassword: values.newPassword,
      })
      void navigate('/login?reset=1', { replace: true })
    } catch (err) {
      if (err instanceof AuthApiError) {
        setErrorMsg(err.parsed.message)
      } else {
        setErrorMsg('Không thể đặt lại mật khẩu lúc này.')
      }
    } finally {
      setShowNewPassword(false)
      setShowConfirmPassword(false)
    }
  }

  return (
    <AuthAccountShell>
      <div className="mx-auto my-2 max-w-[440px] rounded-lg border border-border bg-card p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_16px_40px_-20px_rgba(15,23,42,0.14)] sm:my-6 sm:p-8">
        <div className="mb-5">
          <img src="/images/logo-lockup.png" alt="" className="mb-4 h-9 w-auto object-contain" />
          <h1 className="text-2xl font-bold tracking-[-0.02em] text-foreground">{t('authProfile.resetPassword.title')}</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">{t('authProfile.resetPassword.subtitle')}</p>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="mt-4 rounded-md border border-status-danger-border bg-status-danger px-3 py-2 text-sm text-status-danger-foreground"
          >
            {errorMsg}
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(onSubmit)(e)} className="mt-5 space-y-4" noValidate>
          <div>
            <label htmlFor="rp-token" className="block text-sm font-medium text-foreground">
              Mã đặt lại mật khẩu (Token)
            </label>
            <input
              id="rp-token"
              type="text"
              aria-invalid={Boolean(errors.token)}
              {...register('token')}
              className="soa-input mt-1.5 font-mono text-xs"
            />
            {errors.token && (
              <p className="mt-1 text-xs text-status-danger-foreground">{errors.token.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="rp-newPassword" className="block text-sm font-medium text-foreground">
              Mật khẩu mới
            </label>
            <PasswordInput
              id="rp-newPassword"
              autoComplete="new-password"
              aria-invalid={Boolean(errors.newPassword)}
              visible={showNewPassword}
              onVisibleChange={setShowNewPassword}
              wrapperClassName="mt-1.5"
              {...register('newPassword')}
            />
            {errors.newPassword && (
              <p className="mt-1 text-xs text-status-danger-foreground">{errors.newPassword.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="rp-confirmPassword" className="block text-sm font-medium text-foreground">
              Xác nhận mật khẩu mới
            </label>
            <PasswordInput
              id="rp-confirmPassword"
              autoComplete="new-password"
              aria-invalid={Boolean(errors.confirmPassword)}
              visible={showConfirmPassword}
              onVisibleChange={setShowConfirmPassword}
              wrapperClassName="mt-1.5"
              {...register('confirmPassword')}
            />
            {errors.confirmPassword && (
              <p className="mt-1 text-xs text-status-danger-foreground">{errors.confirmPassword.message}</p>
            )}
          </div>

          <Button type="submit" size="cta" disabled={isSubmitting} className="w-full">
            {isSubmitting ? 'Đang cập nhật...' : t('authProfile.resetPassword.submit')}
          </Button>
        </form>

        <p className="mt-6 border-t border-border pt-4 text-center text-sm text-muted-foreground">
          <Link to="/login" className="soa-link font-medium text-primary">
            Quay lại đăng nhập
          </Link>
        </p>
      </div>
    </AuthAccountShell>
  )
}
