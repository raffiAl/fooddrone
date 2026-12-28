import { useState, type ReactElement } from 'react'
import { Link, useParams } from 'react-router'
import { Ban, MapPin, Package, Plane, Store } from 'lucide-react'
import { useCancelTransaction, useTransactionDetail } from '../../api/hooks'
import { errorMessage, isApiError } from '../../api/client'
import { ScreenHeader } from '../../components/layout/ScreenHeader'
import { Chip } from '../../components/ui/Chip'
import { ErrorState, ListSkeleton } from '../../components/ui/States'
import { Modal } from '../../components/ui/Modal'
import {
  CANCELLABLE_STATUSES,
  DELIVERY_STATUS_LABEL,
  PAYMENT_STATUS_LABEL,
  PAYMENT_STATUS_STYLE,
  TRANSACTION_STATUS_LABEL,
  TRANSACTION_STATUS_STYLE,
} from '../../lib/status'
import { formatRupiah, formatDateTime } from '../../lib/format'
import { useToast } from '../../hooks/useToast'
import type { TransactionDetail } from '../../types/api'

function buildTimeline(tx: TransactionDetail): { label: string; at: string | null }[] {
  return [
    { label: 'Pesanan dibuat', at: tx.placed_at },
    { label: 'Merchant menerima', at: tx.preparing_at },
    { label: 'Makanan siap', at: tx.ready_at },
    { label: 'Paket diambil drone', at: tx.pickup_at },
    { label: 'Drone mengantar', at: tx.delivering_at },
    { label: 'Terkirim', at: tx.delivered_at },
    ...(tx.cancelled_at ? [{ label: 'Dibatalkan', at: tx.cancelled_at }] : []),
  ]
}

export function OrderDetailPage(): ReactElement {
  const { transactionId } = useParams<{ transactionId: string }>()
  const { toast } = useToast()
  const detail = useTransactionDetail(transactionId)
  const cancelMutation = useCancelTransaction()

  const [cancelOpen, setCancelOpen] = useState(false)
  const [reason, setReason] = useState('')

  if (detail.isPending) {
    return (
      <>
        <ScreenHeader title="Detail Pesanan" backTo="/app/orders" />
        <div className="px-4 py-4">
          <ListSkeleton rows={3} />
        </div>
      </>
    )
  }

  if (detail.isError || !detail.data) {
    return (
      <>
        <ScreenHeader title="Detail Pesanan" backTo="/app/orders" />
        <div className="px-4 py-4">
          <ErrorState error={detail.error} onRetry={() => void detail.refetch()} />
        </div>
      </>
    )
  }

  const tx = detail.data
  const canCancel = CANCELLABLE_STATUSES.includes(tx.status)
  const needsPayment = tx.status === 'PENDING' && tx.payment_status === 'UNPAID'
  const timeline = buildTimeline(tx)

  const doCancel = () => {
    cancelMutation.mutate(
      { id: tx.id, reason: reason.trim() || undefined },
      {
        onSuccess: (res) => {
          setCancelOpen(false)
          toast(
            res.payment_status === 'REFUNDED'
              ? 'Pesanan dibatalkan — dana simulasi dikembalikan (REFUNDED).'
              : 'Pesanan dibatalkan.',
            'success',
          )
        },
        onError: (err) => {
          setCancelOpen(false)
          if (isApiError(err) && err.code === 'INVALID_STATE') {
            toast(err.message, 'error')
            void detail.refetch()
          } else {
            toast(errorMessage(err), 'error')
          }
        },
      },
    )
  }

  return (
    <>
      <ScreenHeader title={tx.code} backTo="/app/orders" subtitle={TRANSACTION_STATUS_LABEL[tx.status]} />

      <div className="flex flex-col gap-4 px-4 py-4 pb-28">
        {/* Status hero */}
        <section className="relative overflow-hidden rounded-card bg-white p-4 shadow-card-lg">
          <div className="pointer-events-none absolute -right-8 -top-10 size-32 rounded-full bg-glow/40 blur-3xl" />
          <div className="flex flex-wrap items-center gap-2">
            <Chip className={TRANSACTION_STATUS_STYLE[tx.status]}>
              {TRANSACTION_STATUS_LABEL[tx.status]}
            </Chip>
            <Chip className={PAYMENT_STATUS_STYLE[tx.payment_status]}>
              {PAYMENT_STATUS_LABEL[tx.payment_status]}
            </Chip>
          </div>
          <h1 className="mt-3 font-heading text-2xl font-extrabold tracking-tight text-ink">
            {formatRupiah(tx.total)}
          </h1>
          <p className="mt-1 flex items-center gap-1 text-xs text-ink-soft">
            <Store size={12} /> {tx.merchant.name}
          </p>
          {tx.destination.address && (
            <p className="mt-0.5 flex items-center gap-1 text-xs text-ink-soft">
              <MapPin size={12} /> {tx.destination.address}
            </p>
          )}
          {tx.note && (
            <p className="mt-2 rounded-lg bg-hud px-3 py-1.5 text-xs italic text-ink-soft">
              Catatan: “{tx.note}”
            </p>
          )}
          {tx.cancel_reason && (
            <p className="mt-2 rounded-lg bg-rose-50 px-3 py-1.5 text-xs text-rose-600">
              {tx.cancel_reason}
            </p>
          )}
        </section>

        {/* Aksi utama */}
        {(needsPayment || tx.delivery || tx.status === 'DELIVERED') && (
          <div className="flex flex-col gap-2">
            {needsPayment && (
              <Link to={`/app/payment/${tx.id}`} className="btn-primary w-full">
                Bayar Sekarang — {formatRupiah(tx.total)}
              </Link>
            )}
            {tx.delivery && tx.status !== 'CANCELLED' && tx.status !== 'DELIVERED' && (
              <Link to={`/app/tracking/${tx.id}`} className="btn-soft w-full">
                <Plane size={17} /> Lacak Pesanan
              </Link>
            )}
          </div>
        )}

        {/* Info pengiriman */}
        {tx.delivery && (
          <section className="rounded-card bg-white p-4 shadow-card">
            <h2 className="eyebrow flex items-center gap-1.5">
              <Package size={12} /> Pengiriman
            </h2>
            <div className="mt-2 flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-ink">
                  {DELIVERY_STATUS_LABEL[tx.delivery.delivery_status]}
                </p>
                {tx.delivery.drone ? (
                  <p className="mt-0.5 text-xs text-ink-soft">
                    Drone {tx.delivery.drone.code} · baterai {tx.delivery.drone.battery}%
                  </p>
                ) : (
                  <p className="mt-0.5 text-xs text-ink-soft">Menunggu drone ditugaskan…</p>
                )}
              </div>
              <span className="grid size-11 shrink-0 place-items-center rounded-full bg-bubble text-primary">
                <Plane size={19} />
              </span>
            </div>
          </section>
        )}

        {/* Item & biaya */}
        <section className="flex flex-col gap-2">
          <h2 className="eyebrow">Rincian biaya</h2>
          <ul className="flex flex-col gap-1.5 rounded-card bg-white p-4 shadow-card">
            {tx.items.map((item) => (
              <li key={item.menu_item_id} className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 flex-1 truncate text-ink-soft">
                  {item.name} <span className="font-semibold text-ink">×{item.qty}</span>
                </span>
                <span className="shrink-0 font-semibold text-ink">{formatRupiah(item.subtotal)}</span>
              </li>
            ))}
            <li className="mt-1.5 border-t border-dashed border-black/10 pt-2" />
            <li className="flex justify-between text-sm">
              <span className="text-ink-soft">Subtotal</span>
              <span className="font-semibold text-ink">{formatRupiah(tx.subtotal)}</span>
            </li>
            <li className="flex justify-between text-sm">
              <span className="text-ink-soft">Ongkir drone (flat)</span>
              <span className="font-semibold text-ink">{formatRupiah(tx.delivery_fee)}</span>
            </li>
            <li className="mt-1 flex justify-between border-t border-black/10 pt-2">
              <span className="font-heading text-sm font-bold text-ink">Total</span>
              <span className="font-heading text-base font-extrabold text-primary">
                {formatRupiah(tx.total)}
              </span>
            </li>
          </ul>
        </section>

        {/* Linimasa */}
        <section className="flex flex-col gap-2">
          <h2 className="eyebrow">Linimasa</h2>
          <ol className="flex flex-col gap-0 rounded-card bg-white p-4 shadow-card">
            {timeline.map((step, i) => {
              const reached = step.at !== null
              const isLast = i === timeline.length - 1
              return (
                <li key={step.label} className="flex gap-3">
                  <div className="flex flex-col items-center">
                    <span
                      className={`mt-1 size-2.5 rounded-full ring-4 ${
                        reached ? 'bg-primary ring-primary/15' : 'bg-black/15 ring-black/[0.04]'
                      }`}
                    />
                    {!isLast && (
                      <span
                        className={`w-px flex-1 ${reached && timeline[i + 1]?.at ? 'bg-primary/30' : 'bg-black/10'}`}
                      />
                    )}
                  </div>
                  <div className={`pb-4 ${!isLast ? '' : 'pb-0'}`}>
                    <p className={`text-xs font-semibold ${reached ? 'text-ink' : 'text-ink-soft/60'}`}>
                      {step.label}
                    </p>
                    <p className="text-[11px] text-ink-soft/80">
                      {reached ? formatDateTime(step.at) : '—'}
                    </p>
                  </div>
                </li>
              )
            })}
          </ol>
        </section>

        {/* Tombol batal */}
        {canCancel && (
          <button
            type="button"
            className="btn-soft w-full !text-rose-600 !bg-rose-50 hover:!bg-rose-100"
            onClick={() => setCancelOpen(true)}
          >
            <Ban size={17} /> Batalkan Pesanan
          </button>
        )}
      </div>

      {/* Dialog alasan pembatalan */}
      <Modal
        open={cancelOpen}
        title="Batalkan pesanan?"
        onClose={() => setCancelOpen(false)}
        footer={
          <div className="flex gap-2">
            <button type="button" className="btn-soft flex-1 !min-h-11" onClick={() => setCancelOpen(false)}>
              Kembali
            </button>
            <button
              type="button"
              className="btn-primary flex-1 !min-h-11 !bg-rose-600"
              disabled={cancelMutation.isPending}
              onClick={doCancel}
            >
              {cancelMutation.isPending ? 'Membatalkan…' : 'Ya, Batalkan'}
            </button>
          </div>
        }
      >
        <p className="text-sm leading-relaxed text-ink-soft">
          Pesanan {tx.code} akan dibatalkan
          {tx.payment_status === 'PAID'
            ? ' dan dana simulasi dikembalikan (REFUNDED).'
            : '.'}
        </p>
        <label className="eyebrow mt-3 block" htmlFor="cancel-reason">
          Alasan (opsional, maks. 300)
        </label>
        <textarea
          id="cancel-reason"
          rows={2}
          maxLength={300}
          value={reason}
          placeholder="mis. Salah pilih menu"
          className="mt-1.5 w-full resize-none rounded-xl bg-hud px-3 py-2.5 text-sm text-ink outline-none ring-1 ring-inset ring-black/5 placeholder:text-ink-soft/60 focus:ring-primary/40"
          onChange={(e) => setReason(e.target.value)}
        />
      </Modal>
    </>
  )
}
