import { ChevronLeft, ChevronRight, FileDiff } from 'lucide-react'
import { useState, useSyncExternalStore, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { formatNumber, formatVnd } from '@/lib/format'
import { cn } from '@/lib/utils'
import { defaultReportDateRange, type DailyReportPoint, type PaginationMeta } from './api'
import { integerTicks } from './chart-ticks'

const noopSubscribe = () => () => {}

/** Trả true khi chạy trên trình duyệt có ResizeObserver (tránh cảnh báo Recharts trong SSR / jsdom). */
function useCanRenderChart(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    () => typeof window !== 'undefined' && typeof ResizeObserver !== 'undefined',
    () => false,
  )
}

export type PaginationBarProps = {
  pagination?: PaginationMeta | null
  onPageChange: (page: number) => void
}

export function PaginationBar({ pagination, onPageChange }: PaginationBarProps) {
  const { t } = useTranslation('adminReports')
  if (!pagination || pagination.totalPages <= 1) return null

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-xs text-muted-foreground">
      <span className="tabular-nums">
        {t('common.pagination.summary', {
          page: pagination.page,
          totalPages: pagination.totalPages,
          total: formatNumber(pagination.totalItems),
        })}
      </span>
      <div className="flex items-center gap-1.5">
        <Button
          type="button"
          variant="outline"
          size="xs"
          disabled={pagination.page <= 1}
          onClick={() => onPageChange(Math.max(1, pagination.page - 1))}
        >
          <ChevronLeft aria-hidden="true" />
          {t('common.pagination.prev')}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="xs"
          disabled={pagination.page >= pagination.totalPages}
          onClick={() => onPageChange(pagination.page + 1)}
        >
          {t('common.pagination.next')}
          <ChevronRight aria-hidden="true" />
        </Button>
      </div>
    </div>
  )
}

export type KpiCardProps = {
  label: string
  value: string
  hint?: ReactNode
  icon?: ReactNode
  tone?: 'default' | 'primary' | 'warning' | 'danger' | 'success'
  footer?: ReactNode
}

const KPI_TONE_CLASSES: Record<NonNullable<KpiCardProps['tone']>, string> = {
  default: 'border-border',
  primary: 'border-l-[3px] border-l-primary',
  warning: 'border-l-[3px] border-l-cta',
  danger: 'border-l-[3px] border-l-destructive',
  success: 'border-l-[3px] border-l-status-success-foreground',
}

const KPI_ICON_CLASSES: Record<NonNullable<KpiCardProps['tone']>, string> = {
  default: 'bg-muted/70 text-muted-foreground',
  primary: 'bg-primary-soft text-primary',
  warning: 'bg-status-warning text-status-warning-foreground',
  danger: 'bg-status-danger text-status-danger-foreground',
  success: 'bg-status-success text-status-success-foreground',
}

export function KpiCard({ label, value, hint, icon, tone = 'default', footer }: KpiCardProps) {
  return (
    <article
      className={cn(
        'soa-surface flex flex-col justify-between gap-2.5 p-4 transition-colors hover:border-slate-300 sm:p-5',
        KPI_TONE_CLASSES[tone],
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-[13px] font-medium text-muted-foreground">{label}</span>
        {icon && (
          <span
            aria-hidden="true"
            className={cn('flex size-8 shrink-0 items-center justify-center rounded-md', KPI_ICON_CLASSES[tone])}
          >
            {icon}
          </span>
        )}
      </div>
      <p className="text-2xl font-bold tracking-[-0.02em] text-foreground tabular-nums">{value}</p>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      {footer}
    </article>
  )
}

export type DateRangeFilterProps = {
  from: string
  to: string
  onChange: (range: { from: string; to: string }) => void
}

export function DateRangeFilter({ from, to, onChange }: DateRangeFilterProps) {
  const { t } = useTranslation('adminReports')
  const invalid = Boolean(from && to && from > to)

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-lg border border-border bg-muted/50 p-0.5">
          {([7, 30, 90] as const).map((days) => {
            const preset = defaultReportDateRange(days)
            const active = from === preset.from && to === preset.to
            return (
              <Button
                key={days}
                type="button"
                size="xs"
                variant={active ? 'default' : 'ghost'}
                onClick={() => onChange(preset)}
              >
                {t(`common.presets.${days}d`)}
              </Button>
            )
          })}
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <label className="flex items-center gap-1 text-muted-foreground">
            <span>{t('common.fromDate')}</span>
            <input
              type="date"
              value={from}
              onChange={(event) => onChange({ from: event.target.value, to })}
              aria-invalid={invalid || undefined}
              className="soa-input-sm w-auto text-xs"
            />
          </label>
          <label className="flex items-center gap-1 text-muted-foreground">
            <span>{t('common.toDate')}</span>
            <input
              type="date"
              value={to}
              onChange={(event) => onChange({ from, to: event.target.value })}
              aria-invalid={invalid || undefined}
              className="soa-input-sm w-auto text-xs"
            />
          </label>
        </div>
      </div>
      {invalid && <p className="text-xs text-status-danger-foreground">{t('common.invalidDateRange')}</p>}
    </div>
  )
}

function shortDayLabel(isoDate: string): string {
  const parts = isoDate.split('-')
  return parts.length === 3 ? `${parts[2]}/${parts[1]}` : isoDate
}

function formatTooltipNum(value: unknown, kind: 'currency' | 'count'): string {
  const num = typeof value === 'number' ? value : Number(value ?? 0)
  return kind === 'currency' ? formatVnd(Number.isFinite(num) ? num : 0) : formatNumber(Number.isFinite(num) ? num : 0)
}

export type DailyTrendChartProps = {
  title: string
  data: readonly DailyReportPoint[]
  variant: 'revenue' | 'orders'
  emptyMessage: string
}

export function DailyTrendChart({ title, data, variant, emptyMessage }: DailyTrendChartProps) {
  const { t } = useTranslation('adminReports')
  const canRenderChart = useCanRenderChart()

  const chartData = data.map((point) => ({
    ...point,
    label: shortDayLabel(point.date),
  }))
  const ticks = integerTicks(
    data.flatMap((point) =>
      variant === 'revenue' ? [point.gmvTotal, point.refundTotal] : [point.ordersCount, point.cancelledCount],
    ),
  )

  return (
    <section className="soa-surface space-y-3 p-4 sm:p-5">
      <h2 className="text-sm font-semibold text-foreground">{title}</h2>
      {chartData.length === 0 ? (
        <p className="flex h-[240px] items-center justify-center text-center text-sm text-muted-foreground">
          {emptyMessage}
        </p>
      ) : !canRenderChart ? (
        <div
          aria-label={title}
          className="flex h-[240px] items-center justify-center rounded-lg border border-dashed border-border bg-muted/30 text-xs text-muted-foreground"
        >
          {t('dashboard.charts.ssrPlaceholder')}
        </div>
      ) : (
        <div className="h-[260px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#475569' }} />
              <YAxis
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 11, fill: '#475569' }}
                width={variant === 'revenue' ? 84 : 44}
                domain={[0, ticks[ticks.length - 1]!]}
                ticks={ticks}
                tickFormatter={(v: number) => formatNumber(v)}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#ffffff',
                  borderColor: '#e2e8f0',
                  borderRadius: '8px',
                  boxShadow: '0 8px 20px -6px rgb(15 23 42 / 0.14)',
                  fontSize: '12px',
                }}
                formatter={(val) =>
                  formatTooltipNum(val, variant === 'revenue' ? 'currency' : 'count')
                }
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              {variant === 'revenue' ? (
                <>
                  <Bar
                    dataKey="gmvTotal"
                    name={t('dashboard.charts.gmvLabel')}
                    fill="#1d4ed8"
                    maxBarSize={28}
                    radius={[4, 4, 0, 0]}
                  />
                  <Line
                    type="monotone"
                    dataKey="refundTotal"
                    name={t('dashboard.charts.refundLabel')}
                    stroke="#dc2626"
                    strokeWidth={2}
                    dot={false}
                  />
                </>
              ) : (
                <>
                  <Bar
                    dataKey="ordersCount"
                    name={t('dashboard.charts.ordersLabel')}
                    fill="#047857"
                    maxBarSize={28}
                    radius={[4, 4, 0, 0]}
                  />
                  <Line
                    type="monotone"
                    dataKey="cancelledCount"
                    name={t('dashboard.charts.cancelledLabel')}
                    stroke="#b45309"
                    strokeWidth={2}
                    dot={false}
                  />
                </>
              )}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  )
}

export type JsonDiffViewerProps = {
  beforeState?: Record<string, unknown>
  afterState?: Record<string, unknown>
}

/** Trạng thái trước/sau của bản ghi kiểm toán: nút mở modal rộng thay vì ép khối JSON vào ô bảng. */
export function JsonDiffViewer({ beforeState, afterState }: JsonDiffViewerProps) {
  const { t } = useTranslation('adminReports')
  const [open, setOpen] = useState(false)
  const blocks = [
    beforeState && Object.keys(beforeState).length > 0
      ? { key: 'before', title: t('auditLogs.beforeState'), state: beforeState }
      : null,
    afterState && Object.keys(afterState).length > 0
      ? { key: 'after', title: t('auditLogs.afterState'), state: afterState }
      : null,
  ].filter((block): block is NonNullable<typeof block> => block !== null)

  if (blocks.length === 0) return null

  return (
    <>
      <Button type="button" variant="outline" size="xs" onClick={() => setOpen(true)}>
        <FileDiff aria-hidden="true" />
        {t('auditLogs.toggleDiff')}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle>{t('auditLogs.diffTitle')}</DialogTitle>
            <DialogDescription>{t('auditLogs.diffDescription')}</DialogDescription>
          </DialogHeader>
          <div className={cn('grid gap-4', blocks.length > 1 && 'sm:grid-cols-2')}>
            {blocks.map((block) => (
              <div key={block.key} className="min-w-0">
                <p className="mb-1.5 text-xs font-semibold text-muted-foreground">{block.title}</p>
                <pre className="max-h-[55vh] overflow-auto rounded-md bg-muted/40 p-3 font-mono text-xs leading-relaxed text-foreground">
                  {JSON.stringify(block.state, null, 2)}
                </pre>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
