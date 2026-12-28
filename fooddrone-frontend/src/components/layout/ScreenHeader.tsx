import type { ReactElement, ReactNode } from 'react'
import { Link } from 'react-router'
import { ArrowLeft } from 'lucide-react'

interface ScreenHeaderProps {
  title: string
  subtitle?: string
  /** Path tujuan tombol kembali; kosong = tanpa tombol kembali. */
  backTo?: string
  right?: ReactNode
}

/** Header biru langit ala Figma SkyBite — sticky, blur, tinggi 64px. */
export function ScreenHeader({ title, subtitle, backTo, right }: ScreenHeaderProps): ReactElement {
  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-3 bg-header/85 px-4 shadow-[0_1px_8px_rgba(0,0,0,0.05)] backdrop-blur-xl">
      {backTo && (
        <Link
          to={backTo}
          aria-label="Kembali"
          className="grid size-11 shrink-0 place-items-center rounded-full bg-white/75 text-ink transition hover:bg-white"
        >
          <ArrowLeft size={20} />
        </Link>
      )}
      <div className="min-w-0 flex-1">
        <h1 className="truncate font-heading text-[18px] font-bold leading-tight tracking-[-0.45px] text-ink">
          {title}
        </h1>
        {subtitle && <p className="truncate text-[11px] text-ink/70">{subtitle}</p>}
      </div>
      {right && <div className="shrink-0">{right}</div>}
    </header>
  )
}
