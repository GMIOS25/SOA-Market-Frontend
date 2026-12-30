import { cn } from '@/lib/utils'

type TabBarProps<T extends string> = {
  label: string
  tabs: ReadonlyArray<{ value: T; label: string }>
  value: T
  onChange: (value: T) => void
  className?: string
}

/**
 * Thanh tab gạch chân (WAI-ARIA tabs), cuộn ngang khi không đủ chỗ.
 * `pb-px` + `overflow-y-hidden`: gạch chân 2px của tab đang chọn đè lên viền thanh tab
 * mà không sinh thanh cuộn dọc 1px trên Windows.
 */
export function TabBar<T extends string>({ label, tabs, value, onChange, className }: TabBarProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className={cn(
        'flex min-w-0 gap-1 overflow-x-auto overflow-y-hidden border-b border-border pb-px [scrollbar-width:thin]',
        className,
      )}
    >
      {tabs.map((tab) => (
        <button
          key={tab.value}
          type="button"
          role="tab"
          aria-selected={value === tab.value}
          onClick={() => onChange(tab.value)}
          className={cn(
            '-mb-px shrink-0 whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
            value === tab.value
              ? 'border-primary text-primary'
              : 'border-transparent text-muted-foreground hover:text-foreground',
          )}
        >
          {tab.label}
        </button>
      ))}
    </div>
  )
}
