import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { ReactElement } from 'react'
import type { MenuItem, MerchantSummary } from '../types/api'

/** Item keranjang — nama & harga di-snapshot dari data menu server. */
export interface CartItem {
  menu_item_id: string
  name: string
  price: number
  qty: number
  emoji: string | null
  preparation_time_minutes: number
}

export interface CartState {
  merchant: {
    id: string
    name: string
    lat: number
    lng: number
    address: string | null
  }
  items: CartItem[]
}

/** Referensi merchant yang disimpan keranjang (subset MerchantSummary). */
export type CartMerchantRef = Pick<MerchantSummary, 'id' | 'name' | 'lat' | 'lng' | 'address'>

type CartUpdateResult = 'ok' | 'conflict'

interface CartContextValue {
  cart: CartState | null
  itemCount: number
  /**
   * Ubah jumlah sebuah menu. Return 'conflict' bila keranjang berisi menu
   * merchant lain — pemanggil bertugas meminta konfirmasi ganti keranjang.
   */
  updateQty: (merchant: CartMerchantRef, item: MenuItem, qty: number) => CartUpdateResult
  /** Ganti seluruh isi keranjang dengan satu item dari merchant baru. */
  replaceWith: (merchant: CartMerchantRef, item: MenuItem) => void
  /** Ubah jumlah item yang sudah ada di keranjang (dipakai layar checkout). */
  setQtyDirect: (menuItemId: string, qty: number) => void
  clear: () => void
}

const CartContext = createContext<CartContextValue | null>(null)

const storageKey = (userId: string) => `fooddrone.cart.${userId}`

function loadInitialCart(userId: string): CartState | null {
  try {
    const raw = sessionStorage.getItem(storageKey(userId))
    if (!raw) return null
    const parsed = JSON.parse(raw) as CartState
    if (!parsed.merchant || !Array.isArray(parsed.items)) return null
    return parsed
  } catch {
    return null
  }
}

function merchantRef(m: CartMerchantRef): CartState['merchant'] {
  return { id: m.id, name: m.name, lat: m.lat, lng: m.lng, address: m.address }
}

export function CartProvider({ userId, children }: { userId: string; children: ReactNode }): ReactElement {
  const [cart, setCart] = useState<CartState | null>(() => loadInitialCart(userId))

  useEffect(() => {
    try {
      if (cart) sessionStorage.setItem(storageKey(userId), JSON.stringify(cart))
      else sessionStorage.removeItem(storageKey(userId))
    } catch {
      /* storage penuh / tidak tersedia — abaikan */
    }
  }, [cart, userId])

  const updateQty = useCallback(
    (merchant: CartMerchantRef, item: MenuItem, qty: number): CartUpdateResult => {
      if (qty <= 0) {
        setCart((prev) => {
          if (!prev || prev.merchant.id !== merchant.id) return prev
          const items = prev.items.filter((i) => i.menu_item_id !== item.id)
          return items.length === 0 ? null : { ...prev, items }
        })
        return 'ok'
      }
      if (cart && cart.merchant.id !== merchant.id) return 'conflict'

      const clamped = Math.min(50, Math.max(1, Math.round(qty)))
      setCart((prev) => {
        const base: CartState =
          prev && prev.merchant.id === merchant.id
            ? prev
            : { merchant: merchantRef(merchant), items: [] }
        const items = [...base.items]
        const idx = items.findIndex((i) => i.menu_item_id === item.id)
        if (idx >= 0) {
          items[idx] = { ...items[idx], qty: clamped }
        } else {
          items.push({
            menu_item_id: item.id,
            name: item.name,
            price: item.price,
            qty: clamped,
            emoji: item.emoji,
            preparation_time_minutes: item.preparation_time_minutes,
          })
        }
        return { ...base, items }
      })
      return 'ok'
    },
    [cart],
  )

  const replaceWith = useCallback((merchant: CartMerchantRef, item: MenuItem) => {
    setCart({
      merchant: merchantRef(merchant),
      items: [
        {
          menu_item_id: item.id,
          name: item.name,
          price: item.price,
          qty: 1,
          emoji: item.emoji,
          preparation_time_minutes: item.preparation_time_minutes,
        },
      ],
    })
  }, [])

  const setQtyDirect = useCallback((menuItemId: string, qty: number) => {
    setCart((prev) => {
      if (!prev) return prev
      if (qty <= 0) {
        const items = prev.items.filter((i) => i.menu_item_id !== menuItemId)
        return items.length === 0 ? null : { ...prev, items }
      }
      const items = prev.items.map((i) =>
        i.menu_item_id === menuItemId ? { ...i, qty: Math.min(50, Math.max(1, qty)) } : i,
      )
      return { ...prev, items }
    })
  }, [])

  const clear = useCallback(() => setCart(null), [])

  const value = useMemo<CartContextValue>(() => {
    const itemCount = cart?.items.reduce((sum, i) => sum + i.qty, 0) ?? 0
    return { cart, itemCount, updateQty, replaceWith, setQtyDirect, clear }
  }, [cart, updateQty, replaceWith, setQtyDirect, clear])

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error('useCart harus dipakai di dalam <CartProvider>')
  return ctx
}
