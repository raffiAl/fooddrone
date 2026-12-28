import type { TransactionStatus, DeliveryStatus, PaymentStatus, PaymentRecordStatus, DroneFleetStatus } from '../types/api'

/** Teks status transaksi untuk user (Bagian 7 kontrak). */
export const TRANSACTION_STATUS_LABEL: Record<TransactionStatus, string> = {
  PENDING: 'Menunggu pembayaran',
  PREPARING: 'Merchant menyiapkan pesanan',
  READY: 'Makanan siap diambil drone',
  PICKED_UP: 'Paket diambil drone',
  DELIVERING: 'Drone sedang mengantar',
  DELIVERED: 'Pesanan selesai',
  CANCELLED: 'Dibatalkan',
}

export const TRANSACTION_STATUS_SHORT: Record<TransactionStatus, string> = {
  PENDING: 'Menunggu bayar',
  PREPARING: 'Disiapkan',
  READY: 'Siap diambil',
  PICKED_UP: 'Diambil drone',
  DELIVERING: 'Diantar',
  DELIVERED: 'Selesai',
  CANCELLED: 'Dibatalkan',
}

/** Teks status pengiriman untuk user. */
export const DELIVERY_STATUS_LABEL: Record<DeliveryStatus, string> = {
  PENDING_ASSIGNMENT: 'Mencari drone',
  EN_ROUTE_TO_MERCHANT: 'Drone menuju merchant',
  ARRIVED_AT_MERCHANT: 'Drone tiba di merchant',
  EN_ROUTE_TO_CUSTOMER: 'Drone mengantar pesanan',
  DELIVERED: 'Terkirim',
  ABORTED: 'Mencari drone pengganti',
}

/** Teks status pembayaran untuk user. */
export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  UNPAID: 'Belum dibayar',
  PAID: 'Lunas',
  REFUNDED: 'Dana dikembalikan',
}

export const PAYMENT_RECORD_LABEL: Record<PaymentRecordStatus, string> = {
  PAID: 'Berhasil',
  FAILED: 'Gagal',
  REFUNDED: 'Dikembalikan',
}

/** Status drone armada. */
export const DRONE_STATUS_LABEL: Record<DroneFleetStatus, string> = {
  IDLE: 'Siaga',
  CHARGING: 'Mengisi daya',
  ON_MISSION: 'Bertugas',
  RETURNING_HOME: 'Kembali ke pangkalan',
  MAINTENANCE: 'Perawatan',
}

/** Urutan status transaksi untuk linimasa. */
export const TRANSACTION_STATUS_ORDER: TransactionStatus[] = [
  'PENDING',
  'PREPARING',
  'READY',
  'PICKED_UP',
  'DELIVERING',
  'DELIVERED',
]

/** Status yang masih boleh dibatalkan pelanggan (sebelum paket diambil drone). */
export const CANCELLABLE_STATUSES: TransactionStatus[] = ['PENDING', 'PREPARING', 'READY']

/** Chip warna per status transaksi (key = kelas Tailwind). */
export const TRANSACTION_STATUS_STYLE: Record<TransactionStatus, string> = {
  PENDING: 'bg-amber-50 text-amber-700 ring-amber-200',
  PREPARING: 'bg-sky-50 text-sky-700 ring-sky-200',
  READY: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  PICKED_UP: 'bg-violet-50 text-violet-700 ring-violet-200',
  DELIVERING: 'bg-primary-50 text-primary-700 ring-primary-200',
  DELIVERED: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  CANCELLED: 'bg-rose-50 text-rose-700 ring-rose-200',
}

export const PAYMENT_STATUS_STYLE: Record<PaymentStatus, string> = {
  UNPAID: 'bg-amber-50 text-amber-700 ring-amber-200',
  PAID: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  REFUNDED: 'bg-slate-100 text-slate-600 ring-slate-300',
}
