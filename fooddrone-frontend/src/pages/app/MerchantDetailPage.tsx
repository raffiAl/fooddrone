import { useMemo, useState, type ReactElement } from 'react'
import { Link, useParams } from 'react-router'
import { Clock, MapPin, Minus, Plus, ShoppingBag, Store } from 'lucide-react'
import { useMerchantDetail } from '../../api/hooks'
import type { MenuItem, MerchantSummary } from '../../types/api'
import { ScreenHeader } from '../../components/layout/ScreenHeader'
import { Chip } from '../../components/ui/Chip'
import { ErrorState, ListSkeleton, EmptyState } from '../../components/ui/States'
import { Modal } from '../../components/ui/Modal'
import { useCart } from '../../hooks/useCart'
import { formatRupiah } from '../../lib/format'

function QtyStepper({
  qty,
  onChange,
  disabled,
}: {
  qty: number
  onChange: (qty: number) => void
  disabled?: boolean
}) {
  return (
    <div className="flex items-center gap-2">
      {qty > 0 && (
        <>
          <button
            type="button"
            aria-label="Kurangi jumlah"
            className="grid size-8 place-items-center rounded-lg bg-hud text-primary transition hover:bg-bubble disabled:opacity-40"
            onClick={() => onChange(qty - 1)}
          >
            <Minus size={15} />
          </button>
          <span className="w-5 text-center text-sm font-bold text-ink">{qty}</span>
        </>
      )}
      <button
        type="button"
        aria-label="Tambah jumlah"
        disabled={disabled}
        className="grid size-8 place-items-center rounded-lg bg-primary text-white shadow-card transition hover:brightness-110 disabled:opacity-40"
        onClick={() => onChange(qty + 1)}
      >
        <Plus size={15} />
      </button>
    </div>
  )
}

export function MerchantDetailPage(): ReactElement {
  const { merchantId } = useParams<{ merchantId: string }>()
  const detail = useMerchantDetail(merchantId)
  const { cart, itemCount, updateQty, replaceWith } = useCart()

  const [pendingReplace, setPendingReplace] = useState<{
    merchant: MerchantSummary
    item: MenuItem
  } | null>(null)

  const byCategory = useMemo(() => {
    const items = detail.data?.menu_items ?? []
    const groups = new Map<string, MenuItem[]>()
    for (const item of items) {
      const key = item.category?.trim() || 'Menu'
      const list = groups.get(key) ?? []
      list.push(item)
      groups.set(key, list)
    }
    return [...groups.entries()]
  }, [detail.data])

  const qtyOf = (menuItemId: string): number => {
    if (!cart || cart.merchant.id !== detail.data?.id) return 0
    return cart.items.find((i) => i.menu_item_id === menuItemId)?.qty ?? 0
  }

  const changeQty = (merchant: MerchantSummary, item: MenuItem, qty: number) => {
    const result = updateQty(merchant, item, qty)
    if (result === 'conflict') setPendingReplace({ merchant, item })
  }

  const confirmReplace = () => {
    if (!pendingReplace) return
    replaceWith(pendingReplace.merchant, pendingReplace.item)
    setPendingReplace(null)
  }

  return (
    <>
      <ScreenHeader
        title={detail.data?.name ?? 'Detail Warung'}
        backTo="/app"
        subtitle={detail.data?.address ?? undefined}
      />

      <div className="flex flex-col gap-4 px-4 py-4 pb-28">
        {detail.isPending && <ListSkeleton rows={4} />}
        {detail.isError && <ErrorState error={detail.error} onRetry={() => void detail.refetch()} />}

        {detail.data && (
          <>
            {/* Kartu info merchant */}
            <section className="relative overflow-hidden rounded-card bg-white p-4 shadow-card-lg">
              <div className="pointer-events-none absolute -right-8 -top-10 size-32 rounded-full bg-glow/40 blur-3xl" />
              <div className="flex items-start gap-3">
                <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-bubble text-2xl">
                  {detail.data.emoji ?? <Store size={22} className="text-primary" />}
                </span>
                <div className="min-w-0 flex-1">
                  <h1 className="font-heading text-lg font-bold tracking-tight text-ink">
                    {detail.data.name}
                  </h1>
                  {detail.data.description && (
                    <p className="mt-0.5 text-xs leading-relaxed text-ink-soft">
                      {detail.data.description}
                    </p>
                  )}
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <Chip className="bg-primary-50 text-primary-700 ring-primary-100">
                      <MapPin size={11} /> {detail.data.lat.toFixed(4)}, {detail.data.lng.toFixed(4)}
                    </Chip>
                    <Chip className="bg-hud text-primary ring-primary-100">
                      <Store size={11} /> Mitra aktif
                    </Chip>
                  </div>
                </div>
              </div>
            </section>

            {/* Daftar menu per kategori */}
            {byCategory.length === 0 ? (
              <EmptyState
                title="Menu belum tersedia"
                description="Merchant ini belum menambahkan menu. Coba lagi nanti."
                icon={<Store size={22} />}
              />
            ) : (
              byCategory.map(([category, items]) => (
                <section key={category} className="flex flex-col gap-2">
                  <h2 className="eyebrow">{category}</h2>
                  <ul className="flex flex-col gap-2">
                    {items.map((item) => {
                      const qty = qtyOf(item.id)
                      const unavailable = !item.is_available
                      return (
                        <li
                          key={item.id}
                          className={`flex items-center gap-3 rounded-card bg-white p-3.5 shadow-card ring-1 ring-black/[0.03] ${
                            unavailable ? 'opacity-55' : ''
                          }`}
                        >
                          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-hud text-lg">
                            {item.emoji ?? '🍽'}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <p className="truncate text-sm font-semibold text-ink">{item.name}</p>
                              {unavailable && (
                                <Chip className="shrink-0 bg-rose-50 text-rose-600 ring-rose-100">
                                  Habis
                                </Chip>
                              )}
                            </div>
                            {item.description && (
                              <p className="mt-0.5 line-clamp-1 text-[11px] text-ink-soft">
                                {item.description}
                              </p>
                            )}
                            <div className="mt-1 flex items-center gap-2 text-[11px] text-ink-soft">
                              <span className="font-bold text-primary">
                                {formatRupiah(item.price)}
                              </span>
                              <span className="inline-flex items-center gap-0.5">
                                <Clock size={10} /> {item.preparation_time_minutes} mnt
                              </span>
                            </div>
                          </div>
                          {!unavailable && (
                            <QtyStepper
                              qty={qty}
                              onChange={(n) => changeQty(detail.data, item, n)}
                            />
                          )}
                        </li>
                      )
                    })}
                  </ul>
                </section>
              ))
            )}
          </>
        )}
      </div>

      {/* Bar keranjang mengambang */}
      {itemCount > 0 && (
        <div className="sticky bottom-0 z-30 border-t border-white/60 bg-sticky/90 px-4 py-3 backdrop-blur-xl">
          <Link
            to="/app/checkout"
            className="flex min-h-12 w-full items-center justify-between rounded-full bg-black px-5 text-white shadow-cta transition active:translate-y-px"
          >
            <span className="flex items-center gap-2 text-sm font-semibold">
              <ShoppingBag size={17} />
              {itemCount} item di keranjang
            </span>
            <span className="text-sm font-semibold">Checkout →</span>
          </Link>
        </div>
      )}

      {/* Konfirmasi ganti keranjang */}
      <Modal
        open={pendingReplace !== null}
        title="Ganti isi keranjang?"
        onClose={() => setPendingReplace(null)}
        footer={
          <div className="flex gap-2">
            <button type="button" className="btn-soft flex-1 !min-h-11" onClick={() => setPendingReplace(null)}>
              Batal
            </button>
            <button type="button" className="btn-primary flex-1 !min-h-11" onClick={confirmReplace}>
              Ganti Keranjang
            </button>
          </div>
        }
      >
        <p className="text-sm leading-relaxed text-ink-soft">
          Keranjangmu berisi menu dari <strong>{cart?.merchant.name}</strong>. Menambah menu{' '}
          <strong>{pendingReplace?.merchant.name}</strong> akan mengosongkan keranjang lama.
        </p>
      </Modal>
    </>
  )
}
