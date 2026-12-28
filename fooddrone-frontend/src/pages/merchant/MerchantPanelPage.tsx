import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react'
import { Link } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import {
  Bell,
  BellOff,
  Check,
  ChefHat,
  Clock,
  Drone,
  LogOut,
  PackageCheck,
  Plane,
  RefreshCw,
  Store,
  X,
} from 'lucide-react'
import {
  useAcceptOrder,
  useHealth,
  useMarkOrderReady,
  useMerchantOrders,
  useRejectOrder,
} from '../../api/hooks'
import { errorMessage, isApiError } from '../../api/client'
import type { AcceptOrderResult, MerchantOrderRow, TransactionStatus } from '../../types/api'
import { SEED_ACCOUNTS, type SeedAccount } from '../../lib/accounts'
import { useSession } from '../../hooks/useSession'
import { useToast } from '../../hooks/useToast'
import { Chip } from '../../components/ui/Chip'
import { Modal } from '../../components/ui/Modal'
import {
  DELIVERY_STATUS_LABEL,
  PAYMENT_STATUS_LABEL,
  PAYMENT_STATUS_STYLE,
  TRANSACTION_STATUS_LABEL,
  TRANSACTION_STATUS_SHORT,
  TRANSACTION_STATUS_STYLE,
} from '../../lib/status'
import { formatRupiah, formatDateTime } from '../../lib/format'

type TabKey = 'SEMUA' | 'PENDING' | 'PREPARING' | 'READY' | 'ANTAR' | 'DELIVERED' | 'CANCELLED'

const TABS: { key: TabKey; label: string }[] = [
  { key: 'SEMUA', label: 'Semua' },
  { key: 'PENDING', label: 'Baru' },
  { key: 'PREPARING', label: 'Disiapkan' },
  { key: 'READY', label: 'Siap' },
  { key: 'ANTAR', label: 'Antar' },
  { key: 'DELIVERED', label: 'Selesai' },
  { key: 'CANCELLED', label: 'Batal' },
]

const ANTAR: TransactionStatus[] = ['PICKED_UP', 'DELIVERING']

function beep(): void {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctx) return
    const ctx = new Ctx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.type = 'sine'
    osc.frequency.setValueAtTime(880, ctx.currentTime)
    osc.frequency.setValueAtTime(1174, ctx.currentTime + 0.12)
    gain.gain.setValueAtTime(0.08, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35)
    osc.start()
    osc.stop(ctx.currentTime + 0.35)
    osc.onended = () => void ctx.close()
  } catch {
    /* audio tidak tersedia — abaikan */
  }
}

function inTab(tab: TabKey, o: MerchantOrderRow): boolean {
  if (tab === 'SEMUA') return true
  if (tab === 'ANTAR') return ANTAR.includes(o.status)
  return o.status === tab
}

/** Layar pilih akun owner (dipakai saat belum login sebagai owner). */
function OwnerPicker({ onPick }: { onPick: (a: SeedAccount) => void }): ReactElement {
  const owners = SEED_ACCOUNTS.filter((a) => a.role === 'MERCHANT_OWNER')
  return (
    <main className="grid min-h-dvh place-items-center bg-app px-4">
      <div className="w-full max-w-md">
        <div className="mb-5 text-center">
          <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-navy text-white shadow-cta">
            <Store size={24} />
          </div>
          <h1 className="mt-3 font-heading text-xl font-extrabold tracking-tight text-ink">
            Panel Merchant FoodDrone
          </h1>
          <p className="mt-1 text-xs text-ink-soft">Pilih akun owner warung untuk melanjutkan.</p>
        </div>
        <ul className="flex flex-col gap-2">
          {owners.map((a) => (
            <li key={a.id}>
              <button
                type="button"
                onClick={() => onPick(a)}
                className="flex w-full items-center gap-3 rounded-card bg-white p-4 text-left shadow-card ring-1 ring-black/5 transition hover:bg-hud/60"
              >
                <span className="grid size-11 place-items-center rounded-full bg-bubble font-heading text-sm font-bold text-primary">
                  {a.name.split(' ')[0][0]}
                </span>
                <span className="flex-1">
                  <span className="block text-sm font-semibold text-ink">{a.name}</span>
                  <span className="block text-xs text-ink-soft">Owner {a.merchantName}</span>
                </span>
                <Store size={16} className="text-primary" />
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-center text-[11px] text-ink-soft">
          <Link to="/" className="font-semibold text-primary hover:underline">
            ← Kembali ke pemilih akun
          </Link>
        </p>
      </div>
    </main>
  )
}

export function MerchantPanelPage(): ReactElement {
  const { account, login, logout } = useSession()
  const { toast } = useToast()
  const queryClient = useQueryClient()

  const isOwner = account?.role === 'MERCHANT_OWNER'

  if (!isOwner) {
    return (
      <OwnerPicker
        onPick={(a) => {
          login(a)
          toast(`Selamat datang, ${a.name} — ${a.merchantName}.`, 'success')
        }}
      />
    )
  }

  return <MerchantPanel account={account} onLogout={logout} toast={toast} queryClient={queryClient} />
}

interface PanelProps {
  account: SeedAccount
  onLogout: () => void
  toast: (msg: string, variant?: 'success' | 'error' | 'info') => void
  queryClient: ReturnType<typeof useQueryClient>
}

function MerchantPanel({ account, onLogout, toast, queryClient }: PanelProps): ReactElement {
  const [tab, setTab] = useState<TabKey>('SEMUA')
  const [soundOn, setSoundOn] = useState(() => localStorage.getItem('fooddrone.merchant.sound') !== 'off')

  const orders = useMerchantOrders()
  const health = useHealth()
  const acceptMutation = useAcceptOrder()
  const rejectMutation = useRejectOrder()
  const readyMutation = useMarkOrderReady()

  const [rejectTarget, setRejectTarget] = useState<MerchantOrderRow | null>(null)
  const [rejectReason, setRejectReason] = useState('')
  /** Info drone dari respons accept pada sesi ini (untuk monitor berjalan). */
  const [deliveryInfo, setDeliveryInfo] = useState<Record<string, AcceptOrderResult>>({})
  /** Id pesanan PENDING yang baru masuk (untuk sorotan visual). */
  const [newIds, setNewIds] = useState<Set<string>>(new Set())
  const seenIds = useRef<Set<string> | null>(null)

  const list = orders.data ?? []
  const filtered = useMemo(() => list.filter((o) => inTab(tab, o)), [list, tab])

  const counts = useMemo(() => {
    const by = (s: TransactionStatus | 'ANTAR') =>
      s === 'ANTAR' ? list.filter((o) => ANTAR.includes(o.status)).length : list.filter((o) => o.status === s).length
    return {
      PENDING: by('PENDING'),
      PREPARING: by('PREPARING'),
      READY: by('READY'),
      ANTAR: by('ANTAR'),
      DELIVERED: by('DELIVERED'),
    }
  }, [list])

  // Deteksi pesanan PENDING baru → beep + toast + sorotan.
  useEffect(() => {
    if (!orders.isSuccess) return
    const incoming = list.filter((o) => o.status === 'PENDING').map((o) => o.id)
    if (seenIds.current === null) {
      seenIds.current = new Set(list.map((o) => o.id))
      return
    }
    const fresh = incoming.filter((id) => !seenIds.current!.has(id))
    const incomingRow = list.find((o) => fresh.includes(o.id))
    if (fresh.length > 0 && incomingRow) {
      if (soundOn) beep()
      toast(`Pesanan baru masuk: ${incomingRow.code} dari ${incomingRow.customer_name}.`, 'success')
      setNewIds((prev) => new Set([...prev, ...fresh]))
      const timer = window.setTimeout(() => {
        setNewIds((prev) => {
          const next = new Set(prev)
          fresh.forEach((id) => next.delete(id))
          return next
        })
      }, 60_000)
      seenIds.current = new Set(list.map((o) => o.id))
      return () => window.clearTimeout(timer)
    }
    seenIds.current = new Set(list.map((o) => o.id))
  }, [list, orders.isSuccess, soundOn, toast])

  const backendOk = health.isSuccess && health.data?.status === 'ok'

  const handleStateError = (err: unknown) => {
    if (isApiError(err) && err.code === 'INVALID_STATE') {
      toast(err.message, 'error')
      void queryClient.invalidateQueries({ queryKey: ['merchant-orders'] })
    } else {
      toast(errorMessage(err), 'error')
    }
  }

  const doAccept = (order: MerchantOrderRow) => {
    acceptMutation.mutate(
      { id: order.id },
      {
        onSuccess: (res) => {
          setDeliveryInfo((prev) => ({ ...prev, [order.id]: res }))
          if (res.delivery.drone) {
            toast(
              `Pesanan ${order.code} diterima. Drone ${res.delivery.drone.code} (baterai ${res.delivery.drone.battery}%) sedang menuju warung.`,
              'success',
            )
          } else {
            toast(
              `Pesanan ${order.code} diterima. Armada sedang penuh — pesanan masuk antrean drone.`,
              'info',
            )
          }
        },
        onError: handleStateError,
      },
    )
  }

  const doReject = () => {
    if (!rejectTarget) return
    rejectMutation.mutate(
      { id: rejectTarget.id, reason: rejectReason.trim() || undefined },
      {
        onSuccess: (res) => {
          setRejectTarget(null)
          setRejectReason('')
          toast(
            res.payment_status === 'REFUNDED'
              ? `Pesanan ${res.id.slice(0, 8)} ditolak — dana pelanggan dikembalikan (REFUNDED).`
              : 'Pesanan ditolak.',
            'success',
          )
        },
        onError: (err) => {
          setRejectTarget(null)
          handleStateError(err)
        },
      },
    )
  }

  const doReady = (order: MerchantOrderRow) => {
    readyMutation.mutate(
      { id: order.id },
      {
        onSuccess: () => {
          toast(`Makanan pesanan ${order.code} ditandai siap.`, 'success')
        },
        onError: handleStateError,
      },
    )
  }

  const runningOrders = list.filter((o) =>
    ['PREPARING', 'READY', 'PICKED_UP', 'DELIVERING'].includes(o.status),
  )

  return (
    <div className="min-h-dvh bg-app">
      {/* Header panel */}
      <header className="sticky top-0 z-40 border-b border-black/5 bg-white/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
          <div className="grid size-11 place-items-center rounded-xl bg-navy text-white shadow-cta">
            <Drone size={20} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="eyebrow">FoodDrone Mitra · {account.name}</p>
            <h1 className="truncate font-heading text-lg font-bold tracking-tight text-ink">
              {account.merchantName}
            </h1>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.4px] ${
              backendOk ? 'bg-emerald-500/15 text-emerald-700' : 'bg-rose-500/15 text-rose-600'
            }`}
          >
            <span className={`size-1.5 rounded-full ${backendOk ? 'bg-emerald-500' : 'bg-rose-500'}`} />
            {backendOk ? 'Backend online' : 'Backend offline'}
          </span>
          <button
            type="button"
            aria-label={soundOn ? 'Matikan suara notifikasi' : 'Nyalakan suara notifikasi'}
            title={soundOn ? 'Suara notifikasi aktif' : 'Suara notifikasi mati'}
            onClick={() => {
              const next = !soundOn
              setSoundOn(next)
              localStorage.setItem('fooddrone.merchant.sound', next ? 'on' : 'off')
            }}
            className={`grid size-10 place-items-center rounded-xl transition ${
              soundOn ? 'bg-bubble text-primary' : 'bg-black/[0.05] text-ink-soft'
            }`}
          >
            {soundOn ? <Bell size={17} /> : <BellOff size={17} />}
          </button>
          <button
            type="button"
            aria-label="Muat ulang daftar pesanan"
            title="Muat ulang"
            onClick={() => void queryClient.invalidateQueries({ queryKey: ['merchant-orders'] })}
            className="grid size-10 place-items-center rounded-xl bg-black/[0.05] text-ink-soft transition hover:bg-hud"
          >
            <RefreshCw size={16} className={orders.isFetching ? 'animate-spin' : ''} />
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-black/[0.05] px-3 text-xs font-semibold text-ink-soft transition hover:bg-rose-50 hover:text-rose-600"
          >
            <LogOut size={15} /> Ganti Akun
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        {/* Metrik ringkas */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {[
            { label: 'Pesanan Baru', value: counts.PENDING, icon: <Bell size={15} /> },
            { label: 'Disiapkan', value: counts.PREPARING, icon: <ChefHat size={15} /> },
            { label: 'Siap Diantar', value: counts.READY, icon: <PackageCheck size={15} /> },
            { label: 'Sedang Terbang', value: counts.ANTAR, icon: <Plane size={15} /> },
            { label: 'Selesai', value: counts.DELIVERED, icon: <Check size={15} /> },
          ].map((m) => (
            <div key={m.label} className="rounded-card bg-white p-4 shadow-card">
              <p className="eyebrow flex items-center gap-1.5">{m.icon} {m.label}</p>
              <p className="mt-1.5 font-heading text-2xl font-extrabold tracking-tight text-ink">
                {m.value}
              </p>
            </div>
          ))}
        </section>

        {/* Monitor pesanan berjalan */}
        <section className="mt-6">
          <h2 className="eyebrow flex items-center gap-1.5">
            <Drone size={12} /> Monitor pesanan berjalan
          </h2>
          {runningOrders.length === 0 ? (
            <p className="mt-2 rounded-card bg-white p-4 text-xs text-ink-soft shadow-card">
              Belum ada pesanan yang sedang berjalan.
            </p>
          ) : (
            <ul className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {runningOrders.map((o) => {
                const info = deliveryInfo[o.id]
                return (
                  <li key={o.id} className="rounded-card bg-white p-4 shadow-card">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-heading text-sm font-bold text-ink">{o.code}</span>
                      <Chip className={TRANSACTION_STATUS_STYLE[o.status]}>
                        {TRANSACTION_STATUS_SHORT[o.status]}
                      </Chip>
                    </div>
                    <p className="mt-1 text-xs text-ink-soft">{o.customer_name}</p>
                    {info ? (
                      <div className="mt-2 rounded-lg bg-hud p-2.5 text-[11px] leading-relaxed">
                        <p className="font-semibold text-primary">
                          {DELIVERY_STATUS_LABEL[info.delivery.delivery_status]}
                        </p>
                        {info.delivery.drone ? (
                          <p className="mt-0.5 text-ink-soft">
                            Drone {info.delivery.drone.code} · baterai {info.delivery.drone.battery}%
                          </p>
                        ) : (
                          <p className="mt-0.5 text-ink-soft">Menunggu drone ditugaskan…</p>
                        )}
                      </div>
                    ) : (
                      <p className="mt-2 text-[11px] text-ink-soft/70">
                        Info drone muncul saat pesanan diterima di sesi ini.
                      </p>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        {/* Tab daftar pesanan */}
        <section className="mt-6">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="eyebrow mr-2">Daftar pesanan</h2>
            {TABS.map((t) => {
              const count =
                t.key === 'SEMUA'
                  ? list.length
                  : t.key === 'ANTAR'
                    ? counts.ANTAR
                    : list.filter((o) => o.status === t.key).length
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setTab(t.key)}
                  className={`rounded-full px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.4px] transition ${
                    tab === t.key
                      ? 'bg-black text-white shadow-cta'
                      : 'bg-white text-ink-soft shadow-card hover:bg-hud'
                  }`}
                >
                  {t.label}
                  {t.key !== 'SEMUA' && ` (${count})`}
                </button>
              )
            })}
          </div>

          <div className="relative mt-3 overflow-x-auto rounded-card bg-white shadow-card">
            {orders.isPending ? (
              <div className="p-6 text-center text-sm text-ink-soft">Memuat daftar pesanan…</div>
            ) : orders.isError ? (
              <div className="p-6 text-center">
                <p className="text-sm font-semibold text-rose-600">Gagal memuat pesanan</p>
                <p className="mt-1 text-xs text-ink-soft">{errorMessage(orders.error)}</p>
                <button
                  type="button"
                  className="btn-soft mt-3 !min-h-9 !px-4 !text-xs"
                  onClick={() => void orders.refetch()}
                >
                  Coba Lagi
                </button>
              </div>
            ) : filtered.length === 0 ? (
              <div className="p-8 text-center text-sm text-ink-soft">
                Tidak ada pesanan pada tab ini.
              </div>
            ) : (
              <table className="w-full min-w-[860px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-black/5 text-[10px] uppercase tracking-[0.4px] text-ink-soft">
                    <th className="px-4 py-3 font-bold">Kode</th>
                    <th className="px-4 py-3 font-bold">Waktu</th>
                    <th className="px-4 py-3 font-bold">Pelanggan</th>
                    <th className="px-4 py-3 font-bold">Item</th>
                    <th className="px-4 py-3 font-bold">Total</th>
                    <th className="px-4 py-3 font-bold">Bayar</th>
                    <th className="px-4 py-3 font-bold">Status</th>
                    <th className="px-4 py-3 font-bold">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/5">
                  {filtered.map((o) => {
                    const canAccept = o.status === 'PENDING' && o.payment_status === 'PAID'
                    const canReject = o.status === 'PENDING'
                    const canReady = o.status === 'PREPARING'
                    const isNew = newIds.has(o.id)
                    return (
                      <tr
                        key={o.id}
                        className={`text-sm ${isNew ? 'bg-amber-pill/50' : 'hover:bg-hud/40'}`}
                      >
                        <td className="px-4 py-3">
                          <span className="font-heading font-bold text-ink">{o.code}</span>
                          {isNew && (
                            <span className="ml-2 rounded-full bg-amber-dot px-1.5 py-0.5 text-[9px] font-bold uppercase text-white">
                              Baru
                            </span>
                          )}
                          {o.note && (
                            <p className="mt-0.5 max-w-48 truncate text-[11px] italic text-ink-soft" title={o.note}>
                              “{o.note}”
                            </p>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-ink-soft">
                          <span className="inline-flex items-center gap-1">
                            <Clock size={11} /> {formatDateTime(o.placed_at)}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold text-ink">{o.customer_name}</td>
                        <td className="px-4 py-3 text-xs text-ink-soft">{o.items_count} item</td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs font-bold text-ink">
                          {formatRupiah(o.total)}
                        </td>
                        <td className="px-4 py-3">
                          <Chip className={PAYMENT_STATUS_STYLE[o.payment_status]}>
                            {PAYMENT_STATUS_LABEL[o.payment_status]}
                          </Chip>
                        </td>
                        <td className="px-4 py-3">
                          <Chip className={TRANSACTION_STATUS_STYLE[o.status]}>
                            {TRANSACTION_STATUS_LABEL[o.status]}
                          </Chip>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex gap-1.5">
                            {canAccept && (
                              <button
                                type="button"
                                className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-black px-3 text-xs font-semibold text-white shadow-cta transition active:translate-y-px"
                                disabled={acceptMutation.isPending}
                                onClick={() => doAccept(o)}
                              >
                                <Check size={13} /> Terima
                              </button>
                            )}
                            {canReady && (
                              <button
                                type="button"
                                className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-primary px-3 text-xs font-semibold text-white transition active:translate-y-px"
                                disabled={readyMutation.isPending}
                                onClick={() => doReady(o)}
                              >
                                <ChefHat size={13} /> Tandai Siap
                              </button>
                            )}
                            {canReject && (
                              <button
                                type="button"
                                className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-rose-50 px-3 text-xs font-semibold text-rose-600 transition hover:bg-rose-100"
                                disabled={rejectMutation.isPending}
                                onClick={() => setRejectTarget(o)}
                              >
                                <X size={13} /> Tolak
                              </button>
                            )}
                            {!canAccept && !canReject && !canReady && (
                              <span className="text-[11px] text-ink-soft/60">—</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </div>
          <p className="mt-2 flex items-center gap-1.5 text-[11px] text-ink-soft">
            <RefreshCw size={11} className={orders.isFetching ? 'animate-spin' : ''} />
            Daftar di-refresh otomatis tiap 5 detik.
          </p>
        </section>
      </main>

      {/* Dialog tolak pesanan */}
      <Modal
        open={rejectTarget !== null}
        title={`Tolak pesanan ${rejectTarget?.code ?? ''}?`}
        onClose={() => {
          setRejectTarget(null)
          setRejectReason('')
        }}
        footer={
          <div className="flex gap-2">
            <button
              type="button"
              className="btn-soft flex-1 !min-h-11"
              onClick={() => {
                setRejectTarget(null)
                setRejectReason('')
              }}
            >
              Kembali
            </button>
            <button
              type="button"
              className="btn-primary flex-1 !min-h-11 !bg-rose-600"
              disabled={rejectMutation.isPending}
              onClick={doReject}
            >
              {rejectMutation.isPending ? 'Menolak…' : 'Ya, Tolak'}
            </button>
          </div>
        }
      >
        {rejectTarget?.payment_status === 'PAID' && (
          <p className="mb-2 rounded-lg bg-hud px-3 py-2 text-[11px] text-ink-soft">
            Pesanan sudah lunas — menolak akan membatalkan pesanan dan mengembalikan dana
            pelanggan (REFUNDED).
          </p>
        )}
        <label className="eyebrow block" htmlFor="reject-reason">
          Alasan penolakan (opsional — untuk evaluasi demo)
        </label>
        <textarea
          id="reject-reason"
          rows={2}
          maxLength={300}
          value={rejectReason}
          placeholder="mis. Bahan habis"
          className="mt-1.5 w-full resize-none rounded-xl bg-hud px-3 py-2.5 text-sm text-ink outline-none ring-1 ring-inset ring-black/5 placeholder:text-ink-soft/60 focus:ring-primary/40"
          onChange={(e) => setRejectReason(e.target.value)}
        />
      </Modal>
    </div>
  )
}
