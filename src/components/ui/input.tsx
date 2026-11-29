import * as React from 'react'
import { cn } from '@/lib/utils'

export type InputProps = React.ComponentProps<'input'> & {
  density?: 'default' | 'compact'
}

/** Ô nhập liệu chuẩn hóa theo hệ thống SOA-Market (rounded-md, viền slate-300, focus ring xanh). */
function Input({ className, density = 'default', type = 'text', ...props }: InputProps) {
  return (
    <input
      data-slot="input"
      type={type}
      className={cn(density === 'compact' ? 'soa-input-sm' : 'soa-input', className)}
      {...props}
    />
  )
}

export { Input }
