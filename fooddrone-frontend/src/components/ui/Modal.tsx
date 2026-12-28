import { useEffect, type ReactElement, type ReactNode } from 'react'
import { X } from 'lucide-react'

interface ModalProps {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
}

/** Dialog sederhana gaya SkyBite (kartu putih rounded, backdrop gelap). */
export function Modal({ open, title, onClose, children, footer }: ModalProps): ReactElement | null {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-[1100] flex items-end justify-center sm:items-center">
      <div
        className="absolute inset-0 bg-navy/45 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="relative mx-4 mb-4 w-full max-w-sm rounded-2xl bg-white p-5 shadow-[0_24px_60px_rgba(11,28,48,0.25)] sm:mb-0"
      >
        <div className="mb-3 flex items-start justify-between gap-3">
          <h2 className="font-heading text-base font-bold tracking-tight text-ink">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="grid size-8 shrink-0 place-items-center rounded-full bg-hud text-ink-soft hover:bg-bubble"
          >
            <X size={16} />
          </button>
        </div>
        {children}
        {footer && <div className="mt-4">{footer}</div>}
      </div>
    </div>
  )
}
