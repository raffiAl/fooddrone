import type { ReactElement, ReactNode } from 'react'
import { CloudOff, PackageOpen, RefreshCw } from 'lucide-react'
import { errorMessage } from '../../api/client'

/** Blok skeleton shimmer ala kartu SkyBite. */
export function Skeleton({ className }: { className?: string }): ReactElement {
  return <div className={`animate-pulse rounded-xl bg-black/[0.06] ${className ?? ''}`} />
}

/** Daftar kartu skeleton saat loading. */
export function ListSkeleton({ rows = 3 }: { rows?: number }): ReactElement {
  return (
    <div className="flex flex-col gap-4">
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-24 w-full" />
      ))}
    </div>
  )
}

interface EmptyStateProps {
  title: string
  description?: string
  icon?: ReactNode
  action?: ReactNode
}

export function EmptyState({ title, description, icon, action }: EmptyStateProps): ReactElement {
  return (
    <div className="flex flex-col items-center gap-3 rounded-card bg-white px-6 py-10 text-center shadow-card">
      <div className="grid size-14 place-items-center rounded-full bg-bubble text-primary">
        {icon ?? <PackageOpen size={24} />}
      </div>
      <div>
        <p className="font-heading text-base font-bold text-ink">{title}</p>
        {description && <p className="mt-1 text-xs leading-relaxed text-ink-soft">{description}</p>}
      </div>
      {action}
    </div>
  )
}

interface ErrorStateProps {
  error: unknown
  onRetry?: () => void
}

/** Tampilkan pesan galat dari backend (error.message bahasa Indonesia). */
export function ErrorState({ error, onRetry }: ErrorStateProps): ReactElement {
  return (
    <div className="flex flex-col items-center gap-3 rounded-card bg-white px-6 py-10 text-center shadow-card">
      <div className="grid size-14 place-items-center rounded-full bg-rose-50 text-rose-500">
        <CloudOff size={24} />
      </div>
      <div>
        <p className="font-heading text-base font-bold text-ink">Gagal memuat data</p>
        <p className="mt-1 max-w-xs text-xs leading-relaxed text-ink-soft">{errorMessage(error)}</p>
      </div>
      {onRetry && (
        <button type="button" className="btn-soft !min-h-10 !px-4 !text-xs" onClick={onRetry}>
          <RefreshCw size={14} /> Coba Lagi
        </button>
      )}
    </div>
  )
}
