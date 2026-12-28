import type { ReactElement, ReactNode } from 'react'
import { cn } from '../../lib/cn'

interface ChipProps {
  children: ReactNode
  className?: string
}

/** Chip status berwarna — kelas warna datang dari lib/status.ts. */
export function Chip({ children, className }: ChipProps): ReactElement {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset',
        className,
      )}
    >
      {children}
    </span>
  )
}
