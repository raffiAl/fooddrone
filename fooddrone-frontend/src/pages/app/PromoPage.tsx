import type { ReactElement } from 'react'
import { Ticket } from 'lucide-react'
import { ScreenHeader } from '../../components/layout/ScreenHeader'

/** Placeholder halaman Promo sesuai aturan: layar di Figma tanpa endpoint → Tahap 3. */
export function PromoPage(): ReactElement {
  return (
    <>
      <ScreenHeader title="Promo" />
      <div className="px-4 py-6">
        <div className="flex flex-col items-center gap-3 rounded-card bg-white px-6 py-12 text-center shadow-card">
          <span className="grid size-14 place-items-center rounded-full bg-bubble text-primary">
            <Ticket size={24} />
          </span>
          <div>
            <p className="font-heading text-base font-bold text-ink">Voucher udara hadir di Tahap 3</p>
            <p className="mt-1 text-xs leading-relaxed text-ink-soft">
              Skema voucher sudah tersedia di database, namun endpoint voucher dijadwalkan
              untuk Tahap 3 — jadi belum ada promo yang bisa ditampilkan saat ini.
            </p>
          </div>
        </div>
      </div>
    </>
  )
}
