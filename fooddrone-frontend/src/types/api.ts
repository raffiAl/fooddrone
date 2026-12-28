// =============================================================
// Tipe kontrak API FoodDrone Tahap 2 (sesuai docs/API_CONTRACT.md)
// Sumber kebenaran bentuk data — jangan menambah/mengubah field.
// =============================================================

export type UUID = string

/** Bentuk sukses: { success: true, data } */
export interface ApiSuccessEnvelope<T> {
  success: true
  data: T
}

/** Bentuk gagal: { success: false, error: { code, message, details? } } */
export interface ApiErrorBody {
  code: string
  message: string
  details?: Record<string, unknown>
}

export interface ApiFailureEnvelope {
  success: false
  error: ApiErrorBody
}

/** Kode galat stabil untuk percabangan UI (Bagian 5.5 kontrak). */
export type ApiErrorCode =
  | 'MISSING_AUTH'
  | 'MALFORMED_BODY'
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'FORBIDDEN'
  | 'INVALID_STATE'
  | 'DRONE_NOT_READY'
  | 'INTERNAL'

// ------------------------------------------------------------
// Katalog (Bagian 5.1)
// ------------------------------------------------------------

export interface MerchantSummary {
  id: UUID
  name: string
  description: string | null
  address: string | null
  lat: number
  lng: number
  emoji: string | null
  logo_url: string | null
  cover_url: string | null
  is_active: boolean
}

export interface MenuItem {
  id: UUID
  name: string
  description: string | null
  price: number
  category: string | null
  emoji: string | null
  is_available: boolean
  image_url: string | null
  preparation_time_minutes: number
}

export interface MerchantDetail extends MerchantSummary {
  menu_items: MenuItem[]
}

// ------------------------------------------------------------
// Transaksi pelanggan (Bagian 5.2)
// ------------------------------------------------------------

export type TransactionStatus =
  | 'PENDING'
  | 'PREPARING'
  | 'READY'
  | 'PICKED_UP'
  | 'DELIVERING'
  | 'DELIVERED'
  | 'CANCELLED'

export type PaymentStatus = 'UNPAID' | 'PAID' | 'REFUNDED'
export type PaymentRecordStatus = 'PAID' | 'FAILED' | 'REFUNDED'

export interface GeoPoint {
  lat: number
  lng: number
}

export interface Destination {
  lat: number
  lng: number
  address: string | null
}

export interface MerchantRef {
  id: UUID
  name: string
  lat: number
  lng: number
}

export interface TransactionItem {
  menu_item_id: UUID
  name: string
  price: number
  qty: number
  subtotal: number
}

/** Bentuk dasar transaksi — dipakai respons 201, daftar, dan detail. */
export interface TransactionBase {
  id: UUID
  code: string
  status: TransactionStatus
  payment_status: PaymentStatus
  payment_method: string | null
  user_id: UUID
  merchant: MerchantRef
  subtotal: number
  delivery_fee: number
  total: number
  destination: Destination
  note: string | null
  placed_at: string
}

/** Respons 201 POST /transactions (base + items). */
export interface TransactionCreateResult extends TransactionBase {
  items: TransactionItem[]
}

/** Elemen GET /transactions — bentuk base tanpa items. */
export type TransactionListItem = TransactionBase

export type DeliveryStatus =
  | 'PENDING_ASSIGNMENT'
  | 'EN_ROUTE_TO_MERCHANT'
  | 'ARRIVED_AT_MERCHANT'
  | 'EN_ROUTE_TO_CUSTOMER'
  | 'DELIVERED'
  | 'ABORTED'

export type DroneFleetStatus =
  | 'IDLE'
  | 'CHARGING'
  | 'ON_MISSION'
  | 'RETURNING_HOME'
  | 'MAINTENANCE'

export interface DeliveryDrone {
  code: string
  battery: number
}

export interface DeliverySummary {
  id: UUID
  delivery_status: DeliveryStatus
  drone: DeliveryDrone | null
}

export interface PaymentSummary {
  status: PaymentRecordStatus
  method: string | null
  paid_at: string | null
}

/** GET /transactions/:id — base + items + stempel waktu + delivery + payment. */
export interface TransactionDetail extends TransactionCreateResult {
  preparing_at: string | null
  ready_at: string | null
  pickup_at: string | null
  delivering_at: string | null
  delivered_at: string | null
  cancelled_at: string | null
  cancel_reason: string | null
  delivery: DeliverySummary | null
  payment: PaymentSummary | null
}

export interface CreateTransactionBody {
  merchant_id: UUID
  items: { menu_item_id: UUID; qty: number }[]
  destination_lat: number
  destination_lng: number
  address?: string
  note?: string
}

export interface CancelTransactionResult {
  id: UUID
  status: 'CANCELLED'
  payment_status: PaymentStatus
  cancelled_at: string
  cancel_reason: string | null
}

export interface TrackingDrone {
  code: string
  status: DroneFleetStatus
  battery: number
  lat: number
  lng: number
}

export interface TrackingDelivery {
  status: DeliveryStatus
  drone: TrackingDrone | null
  pickup: GeoPoint
  destination: GeoPoint
  estimated_arrival: string | null
  eta_minutes: number | null
}

export interface TrackPoint {
  lat: number
  lng: number
  battery: number
  recorded_at: string
}

export interface TimelineEntry {
  status: TransactionStatus
  at: string
}

export interface TrackingResult {
  transaction_id: UUID
  code: string
  status: TransactionStatus
  payment_status: PaymentStatus
  merchant_name: string
  delivery: TrackingDelivery | null
  recent_positions: TrackPoint[]
  timeline: TimelineEntry[]
}

// ------------------------------------------------------------
// Pembayaran simulasi (Bagian 5.3)
// ------------------------------------------------------------

export interface PaymentRecord {
  id: UUID
  status: PaymentRecordStatus
  amount: number
  payment_method: string
  payment_provider: string | null
  paid_at: string | null
}

export interface SimulatePaymentResult {
  payment: PaymentRecord
  transaction: {
    id: UUID
    status: TransactionStatus
    payment_status: PaymentStatus
  }
}

// ------------------------------------------------------------
// Panel merchant (Bagian 5.4)
// ------------------------------------------------------------

export interface MerchantOrderRow {
  id: UUID
  code: string
  status: TransactionStatus
  payment_status: PaymentStatus
  total: number
  customer_name: string
  items_count: number
  destination: GeoPoint
  note: string | null
  placed_at: string
}

export interface AcceptOrderResult {
  transaction: {
    id: UUID
    status: TransactionStatus
    preparing_at: string | null
  }
  delivery: {
    id: UUID
    delivery_status: DeliveryStatus
    drone: DeliveryDrone | null
  }
}

export interface RejectOrderResult {
  id: UUID
  status: 'CANCELLED'
  payment_status: PaymentStatus
  cancelled_at: string
  cancel_reason: string | null
}

export interface ReadyOrderResult {
  id: UUID
  status: 'READY'
  ready_at: string
}

// ------------------------------------------------------------
// Health (Bagian 5.5)
// ------------------------------------------------------------

export interface HealthResult {
  status: string
  database: string
}
