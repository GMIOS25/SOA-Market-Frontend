import { RotateCcw, TriangleAlert } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { isRouteErrorResponse, Link, useRouteError } from 'react-router'
import { createIdempotencyKey } from '@/api/idempotency'
import { Button } from '@/components/ui/button'

/** Tóm tắt lỗi để hiển thị / ghi log (không bao giờ hiện stack trace cho người dùng cuối). */
function describe(error: unknown): { status?: number; message: string; stack?: string } {
  if (isRouteErrorResponse(error)) return { status: error.status, message: error.statusText || String(error.data ?? '') }
  if (error instanceof Error) return { message: error.message, stack: error.stack }
  return { message: String(error) }
}

/**
 * `errorElement` cho toàn SPA: thay màn hình lỗi mặc định của React Router (stack trace tiếng Anh) bằng trang
 * tiếng Việt có mã lỗi để báo hỗ trợ, nút tải lại và về trang chủ. Chi tiết kỹ thuật chỉ hiện ở môi trường dev.
 */
export function RouteErrorPage() {
  const { t } = useTranslation()
  const error = useRouteError()
  const info = describe(error)
  // Mã ngắn để người dùng đọc cho CSKH, đối chiếu với log trình duyệt.
  const [code] = useState(() => createIdempotencyKey().slice(0, 8).toUpperCase())

  useEffect(() => {
    console.error(`[RouteError ${code}]`, error)
  }, [code, error])

  return (
    <main id="main" className="mx-auto flex min-h-dvh max-w-lg items-center justify-center p-6">
      <section role="alert" className="soa-surface flex w-full flex-col items-center gap-3 p-8 text-center">
        <span
          aria-hidden="true"
          className="flex size-12 items-center justify-center rounded-lg bg-status-danger text-status-danger-foreground"
        >
          <TriangleAlert className="size-6" />
        </span>
        <h1 className="text-2xl font-bold tracking-[-0.02em] text-foreground">{t('error.unexpectedTitle')}</h1>
        <p className="text-sm text-muted-foreground">{t('error.unexpectedDescription')}</p>
        <p className="text-xs text-muted-foreground">
          {t('error.errorCode')}: <span className="font-mono font-medium text-foreground">{code}</span>
          {info.status ? <span className="font-mono"> · HTTP {info.status}</span> : null}
        </p>
        <div className="mt-2 flex flex-wrap justify-center gap-2">
          <Button type="button" onClick={() => window.location.reload()}>
            <RotateCcw aria-hidden="true" />
            {t('error.reload')}
          </Button>
          <Button asChild variant="outline">
            {/* <a> thật (không dùng client navigation) để thoát hẳn trạng thái lỗi của router. */}
            <Link to="/" reloadDocument>
              {t('error.backHome')}
            </Link>
          </Button>
        </div>
        {import.meta.env.DEV && (
          <details className="mt-4 w-full text-left text-xs">
            <summary className="cursor-pointer text-muted-foreground">{t('error.technicalDetails')}</summary>
            <pre className="mt-2 max-h-64 overflow-auto rounded-md bg-muted p-3 whitespace-pre-wrap">
              {info.message}
              {info.stack ? `\n\n${info.stack}` : ''}
            </pre>
          </details>
        )}
      </section>
    </main>
  )
}
