// =============================================================
// Akun mock untuk login Tahap 2, disesuaikan dengan data
// Supabase tim (bukan seed kontrak).
// Autentikasi = header x-user-id, layar login = pemilih akun.
// =============================================================

export type AccountRole = 'CUSTOMER' | 'MERCHANT_OWNER'

export interface SeedAccount {
  /** UUID user, dipakai sebagai nilai header x-user-id. */
  id: string
  name: string
  role: AccountRole
  /** Khusus owner: nama & id merchant yang dikelola. */
  merchantName?: string
  merchantId?: string
}

export const SEED_ACCOUNTS: SeedAccount[] = [
  {
    id: '3fa10d99-9ce5-46c3-aad7-cfb6e3e0c7b8',
    name: 'Budi Santoso',
    role: 'CUSTOMER',
  },
  {
    id: '04f52951-1ee7-403c-a4e7-7fc4b54a382b',
    name: 'Kantin Nusa Putra',
    role: 'MERCHANT_OWNER',
    merchantName: 'Kantin Nusa Putra',
    merchantId: 'b5761d47-c984-44ed-8696-26f6c6b354d9',
  },
]

export function findAccountById(id: string | null): SeedAccount | null {
  if (!id) return null
  return SEED_ACCOUNTS.find((a) => a.id === id) ?? null
}
