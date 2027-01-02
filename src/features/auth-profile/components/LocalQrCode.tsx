import QRCode from 'qrcode'
import { useEffect, useState } from 'react'

type LocalQrCodeProps = {
  value: string
  size?: number
  className?: string
}

/**
 * Sinh mã QR hoàn toàn phía client bằng thư viện `qrcode` (SVG nội tuyến).
 * Tuyệt đối KHÔNG gửi `otpauthUrl` hoặc TOTP secret tới bất kỳ API QR bên ngoài nào (ADR-09).
 */
export function LocalQrCode({ value, size = 192, className }: LocalQrCodeProps) {
  const [svgMarkup, setSvgMarkup] = useState<string>('')
  const [error, setError] = useState(false)

  useEffect(() => {
    let active = true
    QRCode.toString(value, { type: 'svg', margin: 1, width: size, errorCorrectionLevel: 'M' })
      .then((svg) => {
        if (active) {
          setError(false)
          setSvgMarkup(svg)
        }
      })
      .catch(() => {
        if (active) setError(true)
      })
    return () => {
      active = false
    }
  }, [value, size])

  if (error) {
    return (
      <p className="rounded-md border border-status-danger-border bg-status-danger px-3 py-2 text-xs text-status-danger-foreground">
        Không thể tạo mã QR. Vui lòng nhập khóa thủ công bên dưới.
      </p>
    )
  }

  return (
    <div
      data-testid="local-totp-qr"
      role="img"
      aria-label="Mã QR thiết lập ứng dụng xác thực 2FA"
      className={className ?? 'inline-flex items-center justify-center rounded-lg border border-border bg-white p-3'}
      dangerouslySetInnerHTML={{ __html: svgMarkup }}
    />
  )
}
