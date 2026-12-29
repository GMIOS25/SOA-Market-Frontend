import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import { Button } from '@/components/ui/button'
import { PasswordInput } from '@/components/ui/password-input'
import { AuthAccountShell } from '../components/AuthAccountShell'
import { AuthApiError, apiRegister } from '../api'
import { registerSchema, type RegisterFormValues } from '../schemas'

const PRIVACY_POLICY_VERSION = '2026-11-v1'

export function RegisterPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [bannerError, setBannerError] = useState<string | null>(null)
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      fullName: '',
      email: '',
      phone: '',
      password: '',
      confirmPassword: '',
      privacyConsented: false,
    },
  })

  const onSubmit = async (values: RegisterFormValues) => {
    setBannerError(null)
    try {
      await apiRegister({
        fullName: values.fullName,
        email: values.email,
        phone: values.phone,
        password: values.password,
        privacyConsented: values.privacyConsented,
        privacyPolicyVersion: PRIVACY_POLICY_VERSION,
      })
      void navigate(`/verify-otp?email=${encodeURIComponent(values.email)}`)
    } catch (err) {
      if (err instanceof AuthApiError) {
        if (err.parsed.status === 503) {
          void navigate(`/verify-otp?email=${encodeURIComponent(values.email)}&mailWarn=1`)
          return
        }
        for (const d of err.parsed.details) {
          if (
            d.field === 'fullName' ||
            d.field === 'email' ||
            d.field === 'phone' ||
            d.field === 'password' ||
            d.field === 'privacyConsented'
          ) {
            setError(d.field, { message: d.reason })
          }
        }
        setBannerError(
          err.parsed.correlationId
            ? `${err.parsed.message} (Mã tham chiếu: ${err.parsed.correlationId})`
            : err.parsed.message,
        )
        return
      }
      setBannerError('Không thể đăng ký tài khoản lúc này. Vui lòng thử lại sau.')
    } finally {
      setShowPassword(false)
      setShowConfirmPassword(false)
    }
  }

  return (
    <AuthAccountShell>
      <div className="mx-auto my-2 max-w-[440px] rounded-lg border border-border bg-card p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_16px_40px_-20px_rgba(15,23,42,0.14)] sm:my-6 sm:p-8">
        <div className="mb-5">
          <img src="/images/logo-lockup.png" alt="" className="mb-4 h-9 w-auto object-contain" />
          <h1 className="text-2xl font-bold tracking-[-0.02em] text-foreground">{t('authProfile.register.title')}</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">{t('authProfile.register.subtitle')}</p>
        </div>

        {bannerError && (
          <div
            role="alert"
            className="mt-4 rounded-md border border-status-danger-border bg-status-danger px-3 py-2 text-sm text-status-danger-foreground"
          >
            {bannerError}
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(onSubmit)(e)} className="mt-5 space-y-4" noValidate>
          <div>
            <label htmlFor="reg-fullName" className="block text-sm font-medium text-foreground">
              Họ và tên
            </label>
            <input
              id="reg-fullName"
              type="text"
              autoComplete="name"
              aria-invalid={Boolean(errors.fullName)}
              aria-describedby={errors.fullName ? 'reg-fullName-err' : undefined}
              {...register('fullName')}
              className="soa-input mt-1.5"
              placeholder="Nguyễn Văn A"
            />
            {errors.fullName && (
              <p id="reg-fullName-err" className="mt-1 text-xs text-status-danger-foreground">
                {errors.fullName.message}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="reg-email" className="block text-sm font-medium text-foreground">
              Email
            </label>
            <input
              id="reg-email"
              type="email"
              autoComplete="email"
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? 'reg-email-err' : undefined}
              {...register('email')}
              className="soa-input mt-1.5"
              placeholder="ban@example.com"
            />
            {errors.email && (
              <p id="reg-email-err" className="mt-1 text-xs text-status-danger-foreground">
                {errors.email.message}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="reg-phone" className="block text-sm font-medium text-foreground">
              Số điện thoại
            </label>
            <input
              id="reg-phone"
              type="tel"
              autoComplete="tel"
              aria-invalid={Boolean(errors.phone)}
              aria-describedby={errors.phone ? 'reg-phone-err' : undefined}
              {...register('phone')}
              className="soa-input mt-1.5"
              placeholder="0901234567"
            />
            {errors.phone && (
              <p id="reg-phone-err" className="mt-1 text-xs text-status-danger-foreground">
                {errors.phone.message}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="reg-password" className="block text-sm font-medium text-foreground">
              Mật khẩu
            </label>
            <PasswordInput
              id="reg-password"
              autoComplete="new-password"
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? 'reg-password-err' : undefined}
              visible={showPassword}
              onVisibleChange={setShowPassword}
              wrapperClassName="mt-1.5"
              placeholder="Tối thiểu 8 ký tự gồm chữ và số"
              {...register('password')}
            />
            {errors.password && (
              <p id="reg-password-err" className="mt-1 text-xs text-status-danger-foreground">
                {errors.password.message}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="reg-confirmPassword" className="block text-sm font-medium text-foreground">
              Xác nhận mật khẩu
            </label>
            <PasswordInput
              id="reg-confirmPassword"
              autoComplete="new-password"
              aria-invalid={Boolean(errors.confirmPassword)}
              aria-describedby={errors.confirmPassword ? 'reg-confirmPassword-err' : undefined}
              visible={showConfirmPassword}
              onVisibleChange={setShowConfirmPassword}
              wrapperClassName="mt-1.5"
              {...register('confirmPassword')}
            />
            {errors.confirmPassword && (
              <p id="reg-confirmPassword-err" className="mt-1 text-xs text-status-danger-foreground">
                {errors.confirmPassword.message}
              </p>
            )}
          </div>

          <div className="rounded-md border border-border bg-background/70 p-3.5">
            <label htmlFor="reg-consent" className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-foreground">
              <input
                id="reg-consent"
                type="checkbox"
                aria-invalid={Boolean(errors.privacyConsented)}
                aria-describedby={errors.privacyConsented ? 'reg-consent-err' : 'reg-consent-hint'}
                {...register('privacyConsented')}
                className="mt-0.5 size-4 rounded border-input accent-primary focus-visible:ring-2 focus-visible:ring-ring"
              />
              <span>{t('authProfile.register.consentLabel')}</span>
            </label>
            {errors.privacyConsented ? (
              <p id="reg-consent-err" role="alert" className="mt-1.5 text-xs font-medium text-status-danger-foreground">
                {errors.privacyConsented.message}
              </p>
            ) : (
              <p id="reg-consent-hint" className="mt-1.5 text-[11px] text-muted-foreground">
                {t('authProfile.register.consentHint')}
              </p>
            )}
          </div>

          <Button
            type="submit"
            variant="cta"
            size="cta"
            disabled={isSubmitting}
            className="w-full"
          >
            {isSubmitting ? t('authProfile.register.submitting') : t('authProfile.register.submit')}
          </Button>
        </form>

        <p className="mt-6 border-t border-border pt-4 text-center text-sm text-muted-foreground">
          {t('authProfile.register.hasAccount')}{' '}
          <Link to="/login" className="soa-link font-medium text-primary">
            {t('authProfile.nav.login')}
          </Link>
        </p>
      </div>
    </AuthAccountShell>
  )
}
