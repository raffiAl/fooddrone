import { useMemo, useState, type ReactElement } from 'react'
import { Link, useNavigate } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { MapPin, Plane, Search, Store } from 'lucide-react'
import { useMerchants, useHealth, useTransactions } from '../../api/hooks'
import { ScreenHeader } from '../../components/layout/ScreenHeader'
import { Chip } from '../../components/ui/Chip'
import { EmptyState, ErrorState, ListSkeleton } from '../../components/ui/States'
import { formatRupiah } from '../../lib/format'
import { useSession } from '../../hooks/useSession'

/** Halaman beranda: lokasi + indikator koneksi, pesanan aktif, katalog merchant. */
export function HomePage(): ReactElement {
  const [q, setQ] = useState('')
  const { account } = useSession()
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const merchants = useMerchants(q.trim())
  const health = useHealth()
  const transactions = useTransactions()

  const activeOrder = useMemo(() => {
    const list = transactions.data ?? []
    const active = list.filter((t) =>
      ['PENDING', 'PREPARING', 'READY', 'PICKED_UP', 'DELIVERING'].includes(t.status),
    )
    return active[0] ?? null
  }, [transactions.data])

  const backendOk = health.isSuccess && health.data?.status === 'ok'

  return (
    <>
      <ScreenHeader
        title="FoodDrone"
        subtitle="Kota Sukabumi"
        right={
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.4px] ${
              backendOk ? 'bg-emerald-500/15 text-emerald-700' : 'bg-rose-500/15 text-rose-600'
            }`}
            title={backendOk ? 'Backend tersambung' : 'Backend tidak dapat dihubungi'}
          >
            <span
              className={`size-1.5 rounded-full ${backendOk ? 'bg-emerald-500' : 'bg-rose-500'}`}
            />
            {backendOk ? 'Online' : 'Offline'}
          </span>
        }
      />

      <div className="flex flex-col gap-4 px-4 py-4">
        {/* Kartu lokasi & sapaan */}
        <section className="rounded-card bg-white p-4 shadow-card">
          <p className="eyebrow flex items-center gap-1.5">
            <MapPin size={12} /> Lokasi antar
          </p>
          <p className="mt-1.5 font-heading text-lg font-bold tracking-tight text-ink">
            Kota Sukabumi
          </p>
          <p className="mt-0.5 text-xs text-ink-soft">
            Halo {account?.name.split(' ')[0]}, mau makan apa hari ini?
          </p>
        </section>

        {/* Pesanan aktif — hero card ala Live Flight Tracker */}
        {activeOrder && (
          <Link
            to={
              activeOrder.status === 'PENDING' && activeOrder.payment_status === 'UNPAID'
                ? `/app/payment/${activeOrder.id}`
                : `/app/tracking/${activeOrder.id}`
            }
            className="relative block overflow-hidden rounded-card bg-white p-4 shadow-card-lg"
          >
            <div className="pointer-events-none absolute -right-8 -top-10 size-32 rounded-full bg-glow/40 blur-3xl" />
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-pill px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.4px] text-ink">
                  <span className="size-1.5 rounded-full bg-amber-dot" />
                  {activeOrder.status === 'PENDING' ? 'Menunggu pembayaran' : 'Pesanan aktif'}
                </span>
                <h2 className="mt-2 truncate font-heading text-base font-bold tracking-tight text-ink">
                  {activeOrder.merchant.name}
                </h2>
                <p className="mt-0.5 text-xs text-ink-soft">
                  {activeOrder.code} · {formatRupiah(activeOrder.total)}
                </p>
              </div>
              <span className="grid size-11 shrink-0 place-items-center rounded-full bg-bubble text-primary">
                <Plane size={20} />
              </span>
            </div>
          </Link>
        )}

        {/* Pencarian merchant */}
        <section>
          <div className="flex h-11 items-center gap-2 rounded-xl bg-white px-3.5 shadow-card">
            <Search size={16} className="shrink-0 text-ink-soft" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Cari warung siap-drone…"
              className="w-full bg-transparent text-sm text-ink outline-none placeholder:text-ink-soft/70"
              aria-label="Cari merchant"
            />
          </div>
        </section>

        {/* Katalog merchant */}
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="eyebrow flex items-center gap-1.5">
              <Store size={12} /> Resto siap-drone
            </h2>
            <span className="text-[10px] font-semibold text-ink-soft">
              {(merchants.data?.length ?? 0) } warung
            </span>
          </div>

          {merchants.isPending ? (
            <ListSkeleton rows={4} />
          ) : merchants.isError ? (
            <ErrorState
              error={merchants.error}
              onRetry={() => void queryClient.invalidateQueries({ queryKey: ['merchants'] })}
            />
          ) : (merchants.data?.length ?? 0) === 0 ? (
            <EmptyState
              title="Tidak ada warung yang cocok"
              description={`Tidak ditemukan merchant dengan nama “${q.trim()}”. Coba kata kunci lain.`}
              icon={<Store size={22} />}
            />
          ) : (
            <ul className="flex flex-col gap-3">
              {merchants.data!.map((m) => (
                <li key={m.id}>
                  <button
                    type="button"
                    onClick={() => navigate(`/app/merchant/${m.id}`)}
                    className="flex w-full items-start gap-3 rounded-card bg-white p-3.5 text-left shadow-card ring-1 ring-black/[0.03] transition hover:shadow-card-lg"
                  >
                    <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-bubble text-xl">
                      {m.emoji ?? <Store size={20} className="text-primary" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate font-heading text-sm font-bold tracking-tight text-ink">
                          {m.name}
                        </span>
                        <Chip className="shrink-0 bg-primary-50 text-primary-700 ring-primary-100">
                          Siap drone
                        </Chip>
                      </span>
                      {m.description && (
                        <span className="mt-0.5 block truncate text-xs text-ink-soft">
                          {m.description}
                        </span>
                      )}
                      {m.address && (
                        <span className="mt-1 flex items-start gap-1 text-[11px] leading-snug text-ink-soft/90">
                          <MapPin size={11} className="mt-0.5 shrink-0" />
                          <span className="line-clamp-1">{m.address}</span>
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  )
}
