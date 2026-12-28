import { useMemo, useState, type ReactElement } from 'react'
import { Link, useNavigate } from 'react-router'
import { ChevronRight, ClipboardList, Plane, Wallet } from 'lucide-react'
import { useTransactions } from '../../api/hooks'
import type { TransactionListItem, TransactionStatus } from '../../types/api'
import { ScreenHeader } from '../../components/layout/ScreenHeader'
import { Chip } from '../../components/ui/Chip'
import { EmptyState, ErrorState, ListSkeleton } from '../../components/ui/States'
import { PAYMENT_STATUS_LABEL, PAYMENT_STATUS_STYLE, TRANSACTION_STATUS_SHORT, TRANSACTION_STATUS_STYLE } from '../../lib/status'
import { formatRupiah, formatDateTime } from '../../lib/format'

type TabKey = 'aktif' | 'selesai' | 'semua'

const TABS: { key: TabKey; label: string }[] = [
  { key: 'aktif', label: 'Aktif' },
  { key: 'selesai', label: 'Selesai' },
  { key: 'semua', label: 'Semua' },
]

const ACTIVE_STATUSES: TransactionStatus[] = ['PENDING', 'PREPARING', 'READY', 'PICKED_UP', 'DELIVERING']

function inTab(tab: TabKey, t: TransactionListItem): boolean {
  if (tab === 'aktif') return ACTIVE_STATUSES.includes(t.status)
  if (tab === 'selesai') return t.status === 'DELIVERED'
  return true
}

export function OrdersPage(): ReactElement {
  const navigate = useNavigate()
  const [tab, setTab] = useState<TabKey>('aktif')
  const orders = useTransactions()

  const filtered = useMemo(() => {
    const list = orders.data ?? []
    return list.filter((t) => inTab(tab, t))
  }, [orders.data, tab])

  return (
    <>
      <ScreenHeader title="Pesanan" subtitle="Riwayat & pesanan aktif" />

      <div className="flex flex-col gap-4 px-4 py-4">
        {/* Segmented tabs ala Figma */}
        <div role="tablist" aria-label="Filter pesanan" className="flex rounded-xl bg-hud p-1">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}
              className={`flex-1 rounded-lg py-2 text-xs font-semibold tracking-[0.24px] transition ${
                tab === t.key ? 'bg-white text-primary shadow-card' : 'text-ink-soft'
              }`}
            >
              {t.label}
              {t.key === 'aktif' && (
                <span className="ml-1.5 inline-block size-1.5 rounded-full bg-primary align-middle" />
              )}
            </button>
          ))}
        </div>

        {orders.isPending && <ListSkeleton rows={3} />}
        {orders.isError && <ErrorState error={orders.error} onRetry={() => void orders.refetch()} />}
        {orders.isSuccess && filtered.length === 0 && (
          <EmptyState
            title={tab === 'aktif' ? 'Tidak ada pesanan aktif' : 'Belum ada pesanan'}
            description="Pesanan yang kamu buat akan muncul di sini. Yuk jelajahi warung siap-drone."
            icon={<ClipboardList size={22} />}
            action={
              <button type="button" className="btn-soft !min-h-10 !px-4 !text-xs" onClick={() => navigate('/app')}>
                Mulai Pesan
              </button>
            }
          />
        )}

        <ul className="flex flex-col gap-3">
          {filtered.map((t) => {
            const needsPayment = t.status === 'PENDING' && t.payment_status === 'UNPAID'
            const trackable = ['PICKED_UP', 'DELIVERING'].includes(t.status) || t.status === 'PREPARING' || t.status === 'READY'
            return (
              <li key={t.id}>
                <div className="flex items-stretch gap-1">
                  <Link
                    to={`/app/orders/${t.id}`}
                    className="flex min-w-0 flex-1 flex-col gap-2 rounded-card bg-white p-4 shadow-card ring-1 ring-black/[0.03] transition hover:shadow-card-lg"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-heading text-sm font-bold tracking-tight text-ink">
                        {t.code}
                      </span>
                      <Chip className={TRANSACTION_STATUS_STYLE[t.status]}>
                        {TRANSACTION_STATUS_SHORT[t.status]}
                      </Chip>
                    </div>
                    <p className="truncate text-xs text-ink-soft">
                      {t.merchant.name} · {formatRupiah(t.total)}
                    </p>
                    <p className="text-[11px] text-ink-soft/80">{formatDateTime(t.placed_at)}</p>
                    {t.payment_status !== 'PAID' && t.status !== 'CANCELLED' && (
                      <Chip className={`${PAYMENT_STATUS_STYLE[t.payment_status]} self-start`}>
                        {PAYMENT_STATUS_LABEL[t.payment_status]}
                      </Chip>
                    )}
                  </Link>
                  <div className="flex flex-col justify-center gap-1.5">
                    {needsPayment && (
                      <button
                        type="button"
                        aria-label={`Bayar pesanan ${t.code}`}
                        onClick={() => navigate(`/app/payment/${t.id}`)}
                        className="grid size-12 place-items-center rounded-xl bg-black text-white shadow-cta transition active:translate-y-px"
                      >
                        <Wallet size={18} />
                      </button>
                    )}
                    {trackable && (
                      <button
                        type="button"
                        aria-label={`Lacak pesanan ${t.code}`}
                        onClick={() => navigate(`/app/tracking/${t.id}`)}
                        className="grid size-12 place-items-center rounded-xl bg-bubble text-primary shadow-card transition hover:bg-primary-100"
                      >
                        <Plane size={18} />
                      </button>
                    )}
                  </div>
                </div>
              </li>
            )
          })}
        </ul>

        {orders.isSuccess && filtered.length > 0 && (
          <p className="px-1 text-[11px] text-ink-soft">
            Ketuk kartu untuk detail lengkap <ChevronRight size={11} className="inline" />
          </p>
        )}
      </div>
    </>
  )
}
