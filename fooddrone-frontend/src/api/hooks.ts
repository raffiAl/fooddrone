import { useQuery, useQueryClient, useMutation, keepPreviousData } from '@tanstack/react-query'
import { api } from './client'
import type {
  HealthResult,
  MerchantDetail,
  MerchantSummary,
  AcceptOrderResult,
  CancelTransactionResult,
  CreateTransactionBody,
  MerchantOrderRow,
  ReadyOrderResult,
  RejectOrderResult,
  SimulatePaymentResult,
  TransactionCreateResult,
  TransactionDetail,
  TransactionListItem,
  TransactionStatus,
  TrackingResult,
} from '../types/api'

export const queryKeys = {
  merchants: (q: string) => ['merchants', q] as const,
  merchantDetail: (id: string) => ['merchant-detail', id] as const,
  health: ['health'] as const,
  transactions: (status?: string) => ['transactions', status ?? 'all'] as const,
  transaction: (id: string) => ['transaction', id] as const,
  tracking: (id: string) => ['tracking', id] as const,
  merchantOrders: (status?: string) => ['merchant-orders', status ?? 'all'] as const,
}

// ------------------------------------------------------------
// Katalog & health (publik)
// ------------------------------------------------------------

export function useMerchants(q: string) {
  return useQuery({
    queryKey: queryKeys.merchants(q),
    queryFn: () => api.get<MerchantSummary[]>(`/merchants?q=${encodeURIComponent(q)}`),
    placeholderData: keepPreviousData,
  })
}

export function useMerchantDetail(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.merchantDetail(id ?? ''),
    queryFn: () => api.get<MerchantDetail>(`/merchants/${id}`),
    enabled: Boolean(id),
  })
}

/** Indikator koneksi backend — di-poll pelan (30 detik). */
export function useHealth() {
  return useQuery({
    queryKey: queryKeys.health,
    queryFn: () => api.get<HealthResult>('/health'),
    refetchInterval: 30_000,
    retry: 1,
  })
}

// ------------------------------------------------------------
// Transaksi pelanggan
// ------------------------------------------------------------

export function useCreateTransaction() {
  const qc = useQueryClient()
  return useMutation<TransactionCreateResult, Error, CreateTransactionBody>({
    mutationFn: (body) => api.post<TransactionCreateResult>('/transactions', body, true),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['transactions'] })
    },
  })
}

export function useTransactions(status?: TransactionStatus) {
  return useQuery({
    queryKey: queryKeys.transactions(status),
    queryFn: () =>
      api.get<TransactionListItem[]>(
        status ? `/transactions?status=${encodeURIComponent(status)}` : '/transactions',
        true,
      ),
  })
}

export function useTransactionDetail(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.transaction(id ?? ''),
    queryFn: () => api.get<TransactionDetail>(`/transactions/${id}`, true),
    enabled: Boolean(id),
    refetchInterval: (query) =>
      // Pesanan aktif di-refresh pelan biar statusnya maju juga di layar detail.
      query.state.data && ['PENDING', 'PREPARING', 'READY', 'PICKED_UP', 'DELIVERING'].includes(query.state.data.status)
        ? 5_000
        : false,
  })
}

export function useCancelTransaction() {
  const qc = useQueryClient()
  return useMutation<CancelTransactionResult, Error, { id: string; reason?: string }>({
    mutationFn: ({ id, reason }) =>
      api.post<CancelTransactionResult>(`/transactions/${id}/cancel`, { reason }, true),
    onSuccess: (_data, vars) => {
      void qc.invalidateQueries({ queryKey: ['transactions'] })
      void qc.invalidateQueries({ queryKey: queryKeys.transaction(vars.id) })
      void qc.invalidateQueries({ queryKey: queryKeys.tracking(vars.id) })
      void qc.invalidateQueries({ queryKey: ['merchant-orders'] })
    },
  })
}

/** Tracking realtime — poll tiap 3 detik (aturan Bagian 4.5 kontrak). */
export function useTracking(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.tracking(id ?? ''),
    queryFn: () => api.get<TrackingResult>(`/transactions/${id}/tracking`, true),
    enabled: Boolean(id),
    refetchInterval: 3_000,
  })
}

// ------------------------------------------------------------
// Pembayaran simulasi
// ------------------------------------------------------------

export type SimulateResult = 'success' | 'fail'

export function useSimulatePayment() {
  const qc = useQueryClient()
  return useMutation<SimulatePaymentResult, Error, { transactionId: string; result: SimulateResult }>(
    {
      mutationFn: ({ transactionId, result }) =>
        api.post<SimulatePaymentResult>(`/payments/${transactionId}/simulate`, { result }, true),
      onSuccess: (data) => {
        void qc.invalidateQueries({ queryKey: ['transactions'] })
        void qc.invalidateQueries({ queryKey: queryKeys.transaction(data.transaction.id) })
        void qc.invalidateQueries({ queryKey: ['merchant-orders'] })
      },
    },
  )
}

// ------------------------------------------------------------
// Panel merchant
// ------------------------------------------------------------

/** Daftar pesanan merchant — poll tiap 5 detik (aturan Bagian 4 prompt). */
export function useMerchantOrders(status?: TransactionStatus) {
  return useQuery({
    queryKey: queryKeys.merchantOrders(status),
    queryFn: () =>
      api.get<MerchantOrderRow[]>(
        status
          ? `/merchant/transactions?status=${encodeURIComponent(status)}`
          : '/merchant/transactions',
        true,
      ),
    refetchInterval: 5_000,
  })
}

export function useAcceptOrder() {
  const qc = useQueryClient()
  return useMutation<AcceptOrderResult, Error, { id: string }>({
    mutationFn: ({ id }) =>
      api.post<AcceptOrderResult>(`/merchant/transactions/${id}/accept`, undefined, true),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['merchant-orders'] })
      void qc.invalidateQueries({ queryKey: ['transactions'] })
    },
  })
}

export function useRejectOrder() {
  const qc = useQueryClient()
  return useMutation<RejectOrderResult, Error, { id: string; reason?: string }>({
    mutationFn: ({ id, reason }) =>
      api.post<RejectOrderResult>(`/merchant/transactions/${id}/reject`, { reason }, true),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['merchant-orders'] })
      void qc.invalidateQueries({ queryKey: ['transactions'] })
    },
  })
}

export function useMarkOrderReady() {
  const qc = useQueryClient()
  return useMutation<ReadyOrderResult, Error, { id: string }>({
    mutationFn: ({ id }) =>
      api.post<ReadyOrderResult>(`/merchant/transactions/${id}/ready`, undefined, true),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['merchant-orders'] })
      void qc.invalidateQueries({ queryKey: ['transactions'] })
    },
  })
}
