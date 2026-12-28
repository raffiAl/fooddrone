import { useState, type ReactElement } from 'react'
import { useNavigate } from 'react-router'
import { MapPin, Minus, Navigation, Plus, Store } from 'lucide-react'
import { useCreateTransaction } from '../../api/hooks'
import { errorMessage, isApiError } from '../../api/client'
import { ScreenHeader } from '../../components/layout/ScreenHeader'
import { DestinationPicker } from '../../components/map/DestinationPicker'
import { useCart } from '../../hooks/useCart'
import { useToast } from '../../hooks/useToast'
import { formatRupiah } from '../../lib/format'
import { EmptyState } from '../../components/ui/States'

interface Destination {
  lat: number
  lng: number
}

export function CheckoutPage(): ReactElement {
  const navigate = useNavigate()
  const { cart, setQtyDirect, clear } = useCart()
  const { toast } = useToast()
  const createTransaction = useCreateTransaction()

  const [destination, setDestination] = useState<Destination | null>(null)
  const [address, setAddress] = useState('')
  const [note, setNote] = useState('')

  if (!cart || cart.items.length === 0) {
    return (
      <>
        <ScreenHeader title="Konfirmasi Pesanan" backTo="/app" />
        <div className="px-4 py-6">
          <EmptyState
            title="Keranjang masih kosong"
            description="Pilih menu dari salah satu warung dulu, lalu kembali ke sini untuk checkout."
            icon={<Store size={22} />}
            action={
              <button type="button" className="btn-soft !min-h-10 !px-4 !text-xs" onClick={() => navigate('/app')}>
                Jelajahi Warung
              </button>
            }
          />
        </div>
      </>
    )
  }

  const submit = () => {
    if (!destination) {
      toast('Pilih titik antar di peta terlebih dahulu.', 'error')
      return
    }
    createTransaction.mutate(
      {
        merchant_id: cart.merchant.id,
        items: cart.items.map((i) => ({ menu_item_id: i.menu_item_id, qty: i.qty })),
        destination_lat: Number(destination.lat.toFixed(6)),
        destination_lng: Number(destination.lng.toFixed(6)),
        address: address.trim() || undefined,
        note: note.trim() || undefined,
      },
      {
        onSuccess: (data) => {
          clear()
          toast(`Pesanan ${data.code} dibuat — total ${formatRupiah(data.total)}.`, 'success')
          navigate(`/app/payment/${data.id}`)
        },
        onError: (err) => {
          if (isApiError(err) && err.code === 'VALIDATION_ERROR') {
            // detail 422 bisa berisi unavailable_items dkk. — cukup tampilkan pesan server.
            toast(err.message, 'error')
          } else {
            toast(errorMessage(err), 'error')
          }
        },
      },
    )
  }

  return (
    <>
      <ScreenHeader title="Konfirmasi Pesanan" backTo="/app" subtitle={cart.merchant.name} />

      <div className="flex flex-col gap-4 px-4 py-4 pb-32">
        {/* Ringkasan item */}
        <section className="flex flex-col gap-2">
          <h2 className="eyebrow flex items-center gap-1.5">
            <Store size={12} /> Ringkasan pesanan
          </h2>
          <ul className="flex flex-col gap-2">
            {cart.items.map((item) => (
              <li key={item.menu_item_id} className="flex items-center gap-3 rounded-card bg-white p-3 shadow-card">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-hud text-base">
                  {item.emoji ?? '🍽'}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">{item.name}</p>
                  <p className="text-[11px] text-ink-soft">
                    {formatRupiah(item.price)} / porsi — harga dari server
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Kurangi"
                    className="grid size-7 place-items-center rounded-lg bg-hud text-primary hover:bg-bubble"
                    onClick={() => setQtyDirect(item.menu_item_id, item.qty - 1)}
                  >
                    <Minus size={13} />
                  </button>
                  <span className="w-5 text-center text-sm font-bold">{item.qty}</span>
                  <button
                    type="button"
                    aria-label="Tambah"
                    className="grid size-7 place-items-center rounded-lg bg-primary text-white hover:brightness-110"
                    onClick={() => setQtyDirect(item.menu_item_id, item.qty + 1)}
                  >
                    <Plus size={13} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <p className="rounded-xl bg-hud/70 px-3 py-2 text-[11px] leading-relaxed text-ink-soft">
            Rincian biaya (subtotal, ongkir, dan total) dihitung oleh server dan ditampilkan
            setelah pesanan dibuat.
          </p>
        </section>

        {/* Titik antar */}
        <section className="flex flex-col gap-2">
          <h2 className="eyebrow flex items-center gap-1.5">
            <Navigation size={12} /> Titik antar drone
          </h2>
          <DestinationPicker
            value={destination}
            onChange={setDestination}
            merchant={{ lat: cart.merchant.lat, lng: cart.merchant.lng }}
          />
          <p className="text-[11px] text-ink-soft">
            Ketuk peta untuk menempatkan pin titik antar, atau geser pin-nya.
          </p>
          <div className="rounded-card bg-white p-3 shadow-card">
            <label className="eyebrow" htmlFor="checkout-address">
              Alamat singkat (opsional)
            </label>
            <input
              id="checkout-address"
              type="text"
              value={address}
              maxLength={200}
              placeholder="mis. Jl. Cibadak No. 12, Sukabumi"
              className="mt-1.5 w-full rounded-xl bg-hud px-3 py-2.5 text-sm text-ink outline-none ring-1 ring-inset ring-black/5 placeholder:text-ink-soft/60 focus:ring-primary/40"
              onChange={(e) => setAddress(e.target.value)}
            />
            <label className="eyebrow mt-3 block" htmlFor="checkout-note">
              Catatan untuk merchant (opsional, maks. 300)
            </label>
            <textarea
              id="checkout-note"
              value={note}
              maxLength={300}
              rows={2}
              placeholder="mis. Pedas sedang"
              className="mt-1.5 w-full resize-none rounded-xl bg-hud px-3 py-2.5 text-sm text-ink outline-none ring-1 ring-inset ring-black/5 placeholder:text-ink-soft/60 focus:ring-primary/40"
              onChange={(e) => setNote(e.target.value)}
            />
            {destination && (
              <p className="mt-2 flex items-center gap-1 text-[11px] font-semibold text-primary">
                <MapPin size={11} />
                {destination.lat.toFixed(5)}, {destination.lng.toFixed(5)}
              </p>
            )}
          </div>
        </section>
      </div>

      {/* Sticky CTA hitam pill ala Figma */}
      <div className="sticky bottom-0 z-30 border-t border-white/60 bg-sticky/90 px-4 py-3 backdrop-blur-xl">
        <button
          type="button"
          className="flex min-h-14 w-full items-center justify-between rounded-full bg-black px-6 text-white shadow-cta transition active:translate-y-px disabled:opacity-40"
          disabled={!destination || createTransaction.isPending}
          onClick={submit}
        >
          <span className="text-sm font-semibold">
            {createTransaction.isPending ? 'Membuat pesanan…' : 'Buat Pesanan'}
          </span>
          <span className="text-sm font-semibold">{cart.items.reduce((s, i) => s + i.qty, 0)} item →</span>
        </button>
      </div>
    </>
  )
}
