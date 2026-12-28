import type { ReactElement } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { CheckCircle2, CreditCard, XCircle } from 'lucide-react'
import { useSimulatePayment, useTransactionDetail } from '../../api/hooks'
import { errorMessage, isApiError } from '../../api/client'
import { ScreenHeader } from '../../components/layout/ScreenHeader'
import { Chip } from '../../components/ui/Chip'
import { ErrorState, ListSkeleton } from '../../components/ui/States'
import { PAYMENT_STATUS_LABEL, PAYMENT_STATUS_STYLE, TRANSACTION_STATUS_LABEL, TRANSACTION_STATUS_STYLE } from '../../lib/status'
import { formatRupiah, formatDateTime } from '../../lib/format'
import { useToast } from '../../hooks/useToast'

export function PaymentPage(): ReactElement {
  const { transactionId } = useParams<{ transactionId: string }>()
  const navigate = useNavigate()
  const { toast } = useToast()
  const detail = useTransactionDetail(transactionId)
  const simulate = useSimulatePayment()

  if (detail.isPending) {
    return (
      <>
        <ScreenHeader title="Pembayaran" backTo="/app/orders" />
        <div className="px-4 py-4">
          <ListSkeleton rows={3} />
        </div>
      </>
    )
  }

  if (detail.isError || !detail.data) {
    return (
      <>
        <ScreenHeader title="Pembayaran" backTo="/app/orders" />
        <div className="px-4 py-4">
          <ErrorState error={detail.error} onRetry={() => void detail.refetch()} />
        </div>
      </>
    )
  }

  const tx = detail.data
  const payable = tx.status === 'PENDING' && tx.payment_status === 'UNPAID'

  const pay = (result: 'success' | 'fail') => {
    simulate.mutate(
      { transactionId: tx.id, result },
      {
        onSuccess: (data) => {
          if (data.payment.status === 'PAID') {
            toast(`Pembayaran berhasil — ${formatRupiah(data.payment.amount)}.`, 'success')
            navigate(`/app/orders/${tx.id}`)
          } else {
            toast('Percobaan pembayaran gagal (simulasi). Transaksimu tetap aman — coba lagi.', 'error')
            void detail.refetch()
          }
        },
        onError: (err) => {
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
      <ScreenHeader title="Pembayaran" backTo={`/app/orders/${tx.id}`} subtitle={tx.code} />

      <div className="flex flex-col gap-4 px-4 py-4 pb-8">
        {/* Status transaksi */}
        <section className="rounded-card bg-white p-4 shadow-card-lg">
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
          <p className="mt-1 text-xs text-ink-soft">
            Pesanan {tx.code} · {tx.merchant.name} · dibuat {formatDateTime(tx.placed_at)}
          </p>
        </section>

        {/* Item */}
        <section className="flex flex-col gap-2">
          <h2 className="eyebrow">Rincian item</h2>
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
            <li className="flex items-baseline justify-between text-sm">
              <span className="text-ink-soft">Subtotal</span>
              <span className="font-semibold text-ink">{formatRupiah(tx.subtotal)}</span>
            </li>
            <li className="flex items-baseline justify-between text-sm">
              <span className="text-ink-soft">Ongkir drone (flat)</span>
              <span className="font-semibold text-ink">{formatRupiah(tx.delivery_fee)}</span>
            </li>
            <li className="mt-1 flex items-baseline justify-between border-t border-black/10 pt-2">
              <span className="font-heading text-sm font-bold text-ink">Total</span>
              <span className="font-heading text-base font-extrabold text-primary">
                {formatRupiah(tx.total)}
              </span>
            </li>
          </ul>
          <p className="px-1 text-[11px] text-ink-soft">
            Semua angka di atas diambil langsung dari respons server.
          </p>
        </section>

        {/* Aksi pembayaran simulasi */}
        {payable ? (
          <section className="flex flex-col gap-2">
            <h2 className="eyebrow flex items-center gap-1.5">
              <CreditCard size={12} /> Pembayaran simulasi
            </h2>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                className="btn-primary w-full"
                disabled={simulate.isPending}
                onClick={() => pay('success')}
              >
                <CheckCircle2 size={18} />
                {simulate.isPending ? 'Memproses…' : 'Bayar Berhasil (Simulasi)'}
              </button>
              <button
                type="button"
                className="btn-soft w-full"
                disabled={simulate.isPending}
                onClick={() => pay('fail')}
              >
                <XCircle size={18} /> Simulasikan Gagal
              </button>
            </div>
            <p className="rounded-xl bg-hud/70 px-3 py-2 text-[11px] leading-relaxed text-ink-soft">
              Percobaan gagal tidak membatalkan pesanan — kamu bisa menekan tombol bayar lagi
              sampai berhasil (jejak percobaan tercatat di tabel payments).
            </p>
          </section>
        ) : (
          <section className="rounded-card bg-white p-4 text-center shadow-card">
            <p className="text-sm font-semibold text-ink">
              {tx.payment_status === 'PAID'
                ? 'Pesanan ini sudah lunas.'
                : tx.payment_status === 'REFUNDED'
                  ? 'Dana pesanan ini sudah dikembalikan (REFUNDED).'
                  : 'Pesanan tidak bisa dibayar pada status ini.'}
            </p>
            <Link
              to={`/app/orders/${tx.id}`}
              className="btn-soft mt-3 inline-flex !min-h-10 !px-4 !text-xs"
            >
              Lihat Detail Pesanan
            </Link>
          </section>
        )}
      </div>
    </>
  )
}
