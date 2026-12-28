import type { ReactElement } from 'react'
import { ChevronRight, LogOut, Radio, ShieldCheck, Store, UserRound } from 'lucide-react'
import { Link } from 'react-router'
import { ScreenHeader } from '../../components/layout/ScreenHeader'
import { useSession } from '../../hooks/useSession'

/** Halaman akun: info sesi mock + ganti akun. Profil lengkap menyusul di Tahap 3. */
export function AccountPage(): ReactElement {
  const { account, logout } = useSession()

  return (
    <>
      <ScreenHeader title="Akun Saya" />

      <div className="flex flex-col gap-4 px-4 py-4">
        {/* Kartu profil */}
        <section className="rounded-card bg-white p-4 shadow-card-lg">
          <div className="flex items-center gap-3">
            <span className="grid size-14 place-items-center rounded-2xl bg-bubble font-heading text-lg font-bold text-primary">
              {account?.name
                .split(' ')
                .map((w) => w[0])
                .slice(0, 2)
                .join('')}
            </span>
            <div className="min-w-0">
              <h1 className="truncate font-heading text-base font-bold tracking-tight text-ink">
                {account?.name}
              </h1>
              <p className="mt-0.5 flex items-center gap-1 text-xs text-ink-soft">
                <UserRound size={12} /> Pelanggan FoodDrone
              </p>
              <p className="mt-0.5 font-mono text-[10px] text-ink-soft/70">{account?.id}</p>
            </div>
          </div>
        </section>

        {/* Aksi */}
        <section className="flex flex-col gap-2">
          <Link
            to="/merchant"
            className="flex items-center gap-3 rounded-card bg-white p-4 shadow-card ring-1 ring-black/[0.03]"
          >
            <span className="grid size-10 place-items-center rounded-xl bg-hud text-primary">
              <Store size={18} />
            </span>
            <span className="flex-1">
              <span className="block text-sm font-semibold text-ink">Buka Panel Merchant</span>
              <span className="block text-[11px] text-ink-soft">
                Pindah ke sisi owner warung (pilih akun owner)
              </span>
            </span>
            <ChevronRight size={18} className="text-ink-soft" />
          </Link>

          <div className="flex items-center gap-3 rounded-card bg-white p-4 shadow-card ring-1 ring-black/[0.03]">
            <span className="grid size-10 place-items-center rounded-xl bg-hud text-primary">
              <ShieldCheck size={18} />
            </span>
            <div className="flex-1">
              <p className="text-sm font-semibold text-ink">Autentikasi mock Tahap 2</p>
              <p className="text-[11px] leading-relaxed text-ink-soft">
                Identitas dikirim sebagai header x-user-id; login & profil lengkap menyusul
                di Tahap 3.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => logout()}
            className="flex items-center gap-3 rounded-card bg-white p-4 text-left shadow-card ring-1 ring-black/[0.03]"
          >
            <span className="grid size-10 place-items-center rounded-xl bg-rose-50 text-rose-600">
              <LogOut size={18} />
            </span>
            <span className="flex-1">
              <span className="block text-sm font-semibold text-ink">Ganti Akun</span>
              <span className="block text-[11px] text-ink-soft">Kembali ke pemilih akun seed</span>
            </span>
            <ChevronRight size={18} className="text-ink-soft" />
          </button>
        </section>

        <p className="flex items-center justify-center gap-1 text-[11px] text-ink-soft/70">
          <Radio size={11} /> FoodDrone Tahap 2 — Universitas Nusa Putra
        </p>
      </div>
    </>
  )
}
