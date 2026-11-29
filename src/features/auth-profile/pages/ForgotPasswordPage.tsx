import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { AuthAccountShell } from '../components/AuthAccountShell'
import { AuthApiError, apiForgotPassword } from '../api'
import { forgotPasswordSchema, type ForgotPasswordFormValues } from '../schemas'

export function ForgotPasswordPage() {
  const { t } = useTranslation()
  const [successMsg, setSuccessMsg] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  })

  const onSubmit = async (values: ForgotPasswordFormValues) => {
    setErrorMsg(null)
    setSuccessMsg(null)
    try {
      const res = await apiForgotPassword({ email: values.email })
      setSuccessMsg(res.message)
    } catch (err) {
      if (err instanceof AuthApiError) {
        setErrorMsg(err.parsed.message)
      } else {
        setErrorMsg('Không thể gửi yêu cầu lúc này. Vui lòng thử lại sau.')
      }
    }
  }

  return (
    <AuthAccountShell>
      <div className="mx-auto my-2 max-w-[440px] rounded-lg border border-border bg-card p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_16px_40px_-20px_rgba(15,23,42,0.14)] sm:my-6 sm:p-8">
        <div className="mb-5">
          <img src="/images/logo-lockup.png" alt="" className="mb-4 h-9 w-auto object-contain" />
          <h1 className="text-2xl font-bold tracking-[-0.02em] text-foreground">{t('authProfile.forgotPassword.title')}</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">{t('authProfile.forgotPassword.subtitle')}</p>
        </div>

        {successMsg && (
          <div className="mt-4 rounded-md border border-status-success-border bg-status-success px-3 py-2 text-sm text-status-success-foreground">
            {successMsg}
          </div>
        )}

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
            <label htmlFor="fp-email" className="block text-sm font-medium text-foreground">
              Email đã đăng ký
            </label>
            <input
              id="fp-email"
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

          <Button type="submit" size="cta" disabled={isSubmitting} className="w-full">
            {isSubmitting ? 'Đang gửi...' : t('authProfile.forgotPassword.submit')}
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
