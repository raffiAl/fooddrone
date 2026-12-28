import type { ReactElement } from 'react'
import { Link, useParams } from 'react-router'
import { BatteryCharging, BatteryFull, BatteryLow, Clock, Radio, Store } from 'lucide-react'
import { useTracking } from '../../api/hooks'
import { ScreenHeader } from '../../components/layout/ScreenHeader'
import { Chip } from '../../components/ui/Chip'
import { ErrorState, ListSkeleton } from '../../components/ui/States'
import { TrackingMap } from '../../components/map/TrackingMap'
import {
  DELIVERY_STATUS_LABEL,
  PAYMENT_STATUS_LABEL,
  PAYMENT_STATUS_STYLE,
  TRANSACTION_STATUS_LABEL,
} from '../../lib/status'
import { formatDateTime, formatTime } from '../../lib/format'
import type { TrackingResult } from '../../types/api'

type Stage = 0 | 1 | 2 | 3

const STAGE_LABELS = ['Hub Siap', 'Resto Pick', 'Terbang Aktif', 'Landing']

function deliveryStage(tracking: TrackingResult): Stage {
  const d = tracking.delivery
  if (!d) return 0
  switch (d.status) {
    case 'PENDING_ASSIGNMENT':
      return 0
    case 'EN_ROUTE_TO_MERCHANT':
      return 1
    case 'ARRIVED_AT_MERCHANT':
      return 1
    case 'EN_ROUTE_TO_CUSTOMER':
      return 2
    case 'DELIVERED':
      return 3
    case 'ABORTED':
      return 1
    default:
      return 0
  }
}

function BatteryIcon({ level }: { level: number }): ReactElement {
  if (level >= 60) return <BatteryFull size={14} className="text-emerald-600" />
  if (level >= 30) return <BatteryCharging size={14} className="text-amber-500" />
  return <BatteryLow size={14} className="text-rose-500" />
}

export function TrackingPage(): ReactElement {
  const { transactionId } = useParams<{ transactionId: string }>()
  const tracking = useTracking(transactionId)

  // Snapshot ke variabel lokal supaya narrowing TypeScript tidak menghalangi
  // pola "tampilkan data terakhir saat poll gagal".
  const data = tracking.data
  const initialLoading = tracking.isPending && data === undefined
  const initialError = tracking.isError && data === undefined

  if (initialLoading) {
    return (
      <>
        <ScreenHeader title="Live Flight Tracker" backTo="/app/orders" />
        <div className="px-4 py-4">
          <ListSkeleton rows={3} />
        </div>
      </>
    )
  }

  if (initialError || !data) {
    return (
      <>
        <ScreenHeader title="Live Flight Tracker" backTo="/app/orders" />
        <div className="px-4 py-4">
          <ErrorState error={tracking.error} onRetry={() => void tracking.refetch()} />
        </div>
      </>
    )
  }

  const delivery = data.delivery
  const drone = delivery?.drone ?? null
  const waitingDrone =
    !delivery || delivery.drone === null || delivery.status === 'PENDING_ASSIGNMENT'
  const aborted = delivery?.status === 'ABORTED'
  const stage = deliveryStage(data)
  const phaseKey = `${data.status}-${delivery?.status ?? 'none'}`
  const networkIssue = tracking.isError

  return (
    <>
      <ScreenHeader
        title="Live Flight Tracker"
        backTo="/app/orders"
        subtitle={data.code}
        right={
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/70 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.4px] text-primary">
            <span className="relative flex size-1.5">
              <span className="absolute inline-flex size-1.5 animate-ping rounded-full bg-primary/60" />
              <span className="relative inline-flex size-1.5 rounded-full bg-primary" />
            </span>
            Live · 3s
          </span>
        }
      />

      <div className="flex flex-col gap-4 px-4 py-4 pb-8">
        {networkIssue && (
          <p className="rounded-xl bg-amber-pill px-3 py-2 text-[11px] font-semibold text-ink">
            Koneksi ke server terganggu — menampilkan data terakhir, mencoba lagi…
          </p>
        )}

        {/* Kartu utama tracker */}
        <section className="overflow-hidden rounded-card bg-white shadow-card-lg">
          {/* Header kartu */}
          <div className="flex items-start justify-between gap-3 p-4 pb-3">
            <div className="min-w-0">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-pill px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.4px] text-ink">
                <span className="size-1.5 rounded-full bg-amber-dot" />
                {aborted ? 'Mencari drone pengganti' : DELIVERY_STATUS_LABEL[delivery?.status ?? 'PENDING_ASSIGNMENT']}
              </span>
              <h1 className="mt-2 truncate font-heading text-base font-bold tracking-tight text-ink">
                {data.merchant_name}
              </h1>
              <p className="mt-0.5 text-[11px] text-ink-soft">
                {data.code} · {TRANSACTION_STATUS_LABEL[data.status]}
              </p>
            </div>
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-bubble text-primary">
              <Radio size={20} />
            </span>
          </div>

          {/* Peta */}
          <div className="px-4">
            {delivery ? (
              <TrackingMap
                pickup={delivery.pickup}
                destination={delivery.destination}
                drone={drone}
                recentPositions={data.recent_positions}
                phaseKey={phaseKey}
              />
            ) : (
              <div className="grid h-56 place-items-center rounded-xl bg-hud">
                <div className="flex flex-col items-center gap-2 text-center">
                  <span className="relative grid size-12 place-items-center">
                    <span className="absolute inset-0 animate-ping rounded-full bg-primary/20" />
                    <span className="relative grid size-12 place-items-center rounded-full bg-bubble text-primary">
                      <Radio size={20} />
                    </span>
                  </span>
                  <p className="text-xs font-semibold text-ink">Menunggu drone ditugaskan</p>
                </div>
              </div>
            )}
          </div>

          {/* HUD stat */}
          <div className="p-4 pt-3">
            <div className="flex items-stretch gap-2 rounded-lg bg-hud p-2">
              <div className="flex flex-1 flex-col items-center gap-1 py-1">
                <span className="eyebrow">ETA</span>
                <span className="font-heading text-lg font-bold leading-5 tracking-tight text-ink">
                  {delivery?.eta_minutes != null ? `${delivery.eta_minutes}′` : '—'}
                </span>
              </div>
              <span className="w-px bg-black/5" />
              <div className="flex flex-1 flex-col items-center gap-1 py-1">
                <span className="eyebrow">ID Drone</span>
                <span className="font-heading text-lg font-bold leading-5 tracking-tight text-primary">
                  {drone?.code ?? '—'}
                </span>
              </div>
              <span className="w-px bg-black/5" />
              <div className="flex flex-1 flex-col items-center gap-1 py-1">
                <span className="eyebrow">Baterai</span>
                <span className="flex items-center gap-1 font-heading text-lg font-bold leading-5 tracking-tight text-ink">
                  {drone ? (
                    <>
                      <BatteryIcon level={drone.battery} />
                      {drone.battery}%
                    </>
                  ) : (
                    '—'
                  )}
                </span>
              </div>
            </div>
            {delivery?.estimated_arrival && (
              <p className="mt-1.5 flex items-center justify-center gap-1 text-[11px] text-ink-soft">
                <Clock size={11} /> Perkiraan tiba {formatDateTime(delivery.estimated_arrival)}
              </p>
            )}
          </div>

          {/* Stepper 4 tahap */}
          <div className="border-t border-black/5 px-4 pb-4 pt-3">
            <div className="flex items-center">
              {STAGE_LABELS.map((label, i) => {
                const done = i < stage
                const current = i === stage
                return (
                  <div key={label} className="flex flex-1 items-center last:flex-none">
                    <div className="flex flex-col items-center gap-1">
                      <span
                        className={`grid size-6 place-items-center rounded-full text-[10px] font-bold ${
                          done || current
                            ? 'bg-primary text-white shadow-card'
                            : 'bg-black/[0.08] text-ink-soft'
                        }`}
                      >
                        {i + 1}
                      </span>
                      <span
                        className={`text-[9px] font-bold uppercase tracking-[0.4px] ${
                          done || current ? 'text-ink' : 'text-ink-soft/50'
                        }`}
                      >
                        {label}
                      </span>
                    </div>
                    {i < STAGE_LABELS.length - 1 && (
                      <span
                        className={`mx-1 h-1 flex-1 rounded-full ${
                          i < stage ? 'bg-primary' : 'bg-black/[0.08]'
                        }`}
                        style={{ marginTop: -14 }}
                      />
                    )}
                  </div>
                )
              })}
            </div>
            {waitingDrone && !aborted && (
              <p className="mt-3 rounded-lg bg-hud px-3 py-2 text-center text-[11px] font-semibold text-primary">
                Sedang mencari drone terdekat — pesananmu otomatis terisi begitu ada drone siap.
              </p>
            )}
            {aborted && (
              <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-center text-[11px] font-semibold text-rose-600">
                Drone batal bertugas (mis. baterai kritis). Backend sedang mencari drone pengganti…
              </p>
            )}
          </div>
        </section>

        {/* Linimasa status transaksi */}
        <section className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <h2 className="eyebrow">Linimasa</h2>
            <Chip className={PAYMENT_STATUS_STYLE[data.payment_status]}>
              {PAYMENT_STATUS_LABEL[data.payment_status]}
            </Chip>
          </div>
          <ol className="flex flex-col rounded-card bg-white p-4 shadow-card">
            {data.timeline.map((entry, i) => {
              const isLast = i === data.timeline.length - 1
              return (
                <li key={`${entry.status}-${entry.at}`} className="flex gap-3">
                  <div className="flex flex-col items-center">
                    <span
                      className={`mt-1 size-2.5 rounded-full ring-4 ${
                        isLast ? 'bg-primary ring-primary/15' : 'bg-primary/40 ring-primary/10'
                      }`}
                    />
                    {!isLast && <span className="w-px flex-1 bg-primary/20" />}
                  </div>
                  <div className={isLast ? 'pb-1' : 'pb-3'}>
                    <p className="text-xs font-semibold text-ink">{TRANSACTION_STATUS_LABEL[entry.status]}</p>
                    <p className="text-[11px] text-ink-soft/80">{formatTime(entry.at)}</p>
                  </div>
                </li>
              )
            })}
          </ol>
        </section>

        {/* Jejak penerbangan */}
        <section className="flex flex-col gap-2">
          <h2 className="eyebrow flex items-center gap-1.5">
            <Store size={12} /> Jejak penerbangan
          </h2>
          <div className="flex items-center justify-between rounded-card bg-white px-4 py-3 shadow-card">
            <p className="text-xs text-ink-soft">Titik jejak diterima</p>
            <p className="font-heading text-sm font-bold text-ink">{data.recent_positions.length}/20</p>
          </div>
          <p className="px-1 text-[11px] text-ink-soft">
            Data posisi drone di-poll tiap 3 detik; jejak maksimal 20 titik terakhir dari server.
          </p>
        </section>

        <Link to={`/app/orders/${data.transaction_id}`} className="btn-soft w-full">
          Lihat Detail Pesanan
        </Link>
      </div>
    </>
  )
}
