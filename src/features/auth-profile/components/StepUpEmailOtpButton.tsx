import { useEffect, useState } from 'react'
import { Mail } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { AuthApiError, apiSendStepUp2FAOTP } from '../api'

type StepUpEmailOtpButtonProps = {
  className?: string
}

/**
 * Nút gửi mã OTP xác thực bước tăng cường (STEPUP_2FA) cho tài khoản dùng phương thức EMAIL_OTP.
 * Tránh deadlock khi đổi mật khẩu, đổi email, tắt 2FA, tạo lại mã dự phòng, thiết lập lại 2FA hoặc xóa tài khoản.
 */
export function StepUpEmailOtpButton({ className }: StepUpEmailOtpButtonProps) {
  const [sending, setSending] = useState(false)
  const [cooldown, setCooldown] = useState(0)
  const [info, setInfo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [cooldown])

  const handleSend = async () => {
    setSending(true)
    setInfo(null)
    setError(null)
    try {
      const res = await apiSendStepUp2FAOTP()
      setCooldown(60)
      setInfo(res.maskedEmail ? `Đã gửi mã OTP tới ${res.maskedEmail}.` : res.message)
    } catch (err) {
      if (err instanceof AuthApiError) {
        if (err.parsed.retryAfterSeconds) setCooldown(err.parsed.retryAfterSeconds)
        setError(err.parsed.message)
      } else {
        setError('Không thể gửi mã OTP qua email lúc này.')
      }
    } finally {
      setSending(false)
    }
  }

  return (
    <div className={className}>
      <Button
        type="button"
        variant="outline"
        size="xs"
        disabled={sending || cooldown > 0}
        onClick={() => void handleSend()}
      >
        <Mail className="size-3.5" aria-hidden="true" />
        {sending
          ? 'Đang gửi OTP...'
          : cooldown > 0
            ? `Gửi lại mã OTP sau ${cooldown}s`
            : 'Gửi mã OTP qua email'}
      </Button>
      {info && (
        <p role="status" className="mt-1 text-xs text-status-success-foreground">
          {info}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-1 text-xs text-status-danger-foreground">
          {error}
        </p>
      )}
    </div>
  )
}
