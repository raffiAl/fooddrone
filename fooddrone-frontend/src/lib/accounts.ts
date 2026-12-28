// =============================================================
// Akun seed Tahap 2 untuk login mock (Bagian 6 kontrak).
// Autentikasi = header x-user-id, layar login = pemilih akun.
// =============================================================

export type AccountRole = 'CUSTOMER' | 'MERCHANT_OWNER'

export interface SeedAccount {
  /** UUID user — dipakai sebagai nilai header x-user-id. */
  id: string
  name: string
  role: AccountRole
  /** Khusus owner: nama & id merchant yang dikelola. */
  merchantName?: string
  merchantId?: string
}

export const SEED_ACCOUNTS: SeedAccount[] = [
  {
    id: '00000000-0000-4000-8000-000000000101',
    name: 'Dewi Lestari',
    role: 'CUSTOMER',
  },
  {
    id: '00000000-0000-4000-8000-000000000102',
    name: 'Budi Santoso',
    role: 'CUSTOMER',
  },
  {
    id: '00000000-0000-4000-8000-000000000201',
    name: 'Sari Wulandani',
    role: 'MERCHANT_OWNER',
    merchantName: 'Warung Bu Sari',
    merchantId: '00000000-0000-4000-8000-000000000301',
  },
  {
    id: '00000000-0000-4000-8000-000000000202',
    name: 'Andi Pratama',
    role: 'MERCHANT_OWNER',
    merchantName: 'Kopi Nusantara',
    merchantId: '00000000-0000-4000-8000-000000000302',
  },
  {
    id: '00000000-0000-4000-8000-000000000203',
    name: 'Yunus Hidayat',
    role: 'MERCHANT_OWNER',
    merchantName: 'Martabak Bang Yunus',
    merchantId: '00000000-0000-4000-8000-000000000303',
  },
]

export function findAccountById(id: string | null): SeedAccount | null {
  if (!id) return null
  return SEED_ACCOUNTS.find((a) => a.id === id) ?? null
}
