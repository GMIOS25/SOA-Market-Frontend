import * as React from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'

export type PasswordInputProps = Omit<React.ComponentProps<'input'>, 'type'> & {
  density?: 'default' | 'compact'
  wrapperClassName?: string
  visible?: boolean
  onVisibleChange?: (visible: boolean) => void
  showLabel?: string
  hideLabel?: string
}

/** Ô nhập mật khẩu có nút chuyển đổi hiển thị/ẩn dùng chung (REQ-QOL-001, NFR-USA-004). */
function PasswordInput({
  ref,
  id,
  className,
  wrapperClassName,
  density = 'default',
  disabled,
  visible: controlledVisible,
  onVisibleChange,
  showLabel,
  hideLabel,
  ...props
}: PasswordInputProps) {
  const { t } = useTranslation()
  const generatedId = React.useId()
  const inputId = id ?? generatedId
  const toggleId = `${inputId}-toggle`

  const [internalVisible, setInternalVisible] = React.useState(false)
  const isVisible = controlledVisible ?? internalVisible

  const internalInputRef = React.useRef<HTMLInputElement | null>(null)
  const mergedRef = React.useCallback(
    (node: HTMLInputElement | null) => {
      internalInputRef.current = node
      if (typeof ref === 'function') {
        ref(node)
      } else if (ref) {
        ref.current = node
      }
    },
    [ref],
  )

  React.useEffect(() => {
    const form = internalInputRef.current?.form
    if (!form) return
    const handleReset = () => {
      if (controlledVisible === undefined) {
        setInternalVisible(false)
      }
      onVisibleChange?.(false)
    }
    form.addEventListener('reset', handleReset)
    return () => {
      form.removeEventListener('reset', handleReset)
    }
  }, [controlledVisible, onVisibleChange])

  const handleToggle = () => {
    const next = !isVisible
    if (controlledVisible === undefined) {
      setInternalVisible(next)
    }
    onVisibleChange?.(next)
  }

  return (
    <div data-slot="password-input" className={cn('relative', wrapperClassName)}>
      <input
        ref={mergedRef}
        id={inputId}
        data-slot="input"
        type={isVisible ? 'text' : 'password'}
        disabled={disabled}
        className={cn(
          density === 'compact' ? 'soa-input-sm' : 'soa-input',
          'soa-password-input pr-10',
          className,
        )}
        {...props}
      />
      <button
        id={toggleId}
        type="button"
        disabled={disabled}
        aria-label={isVisible ? (hideLabel ?? t('passwordInput.hide')) : (showLabel ?? t('passwordInput.show'))}
        aria-pressed={isVisible}
        aria-controls={inputId}
        onClick={handleToggle}
        className={cn(
          'absolute top-1/2 right-1 inline-flex -translate-y-1/2 items-center justify-center rounded text-muted-foreground transition-colors duration-120 hover:bg-muted/70 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50',
          density === 'compact' ? 'size-7' : 'size-8',
        )}
      >
        {isVisible ? <EyeOff aria-hidden="true" className="size-4" /> : <Eye aria-hidden="true" className="size-4" />}
      </button>
    </div>
  )
}

export { PasswordInput }
