import type { ReactElement } from 'react'
import { useNavigate } from 'react-router'
import { Drone, Store, UserRound, ChevronRight, Radio } from 'lucide-react'
import { SEED_ACCOUNTS, type SeedAccount } from '../lib/accounts'
import { useSession } from '../hooks/useSession'

function AccountButton({
  account,
  onPick,
}: {
  account: SeedAccount
  onPick: (a: SeedAccount) => void
}): ReactElement {
  const initials = account.name
    .split(' ')
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
  return (
    <button
      type="button"
      onClick={() => onPick(account)}
      className="group flex w-full items-center gap-3 rounded-xl bg-white p-3 text-left shadow-card ring-1 ring-black/5 transition hover:bg-hud/60"
    >
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-bubble font-heading text-sm font-bold text-primary">
        {initials}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-ink">{account.name}</span>
        <span className="block truncate text-xs text-ink-soft">
          {account.role === 'CUSTOMER' ? 'Pelanggan' : `Owner ${account.merchantName}`}
        </span>
      </span>
      <ChevronRight size={18} className="shrink-0 text-ink-soft group-hover:text-primary" />
    </button>
  )
}

export function AccountPickerPage(): ReactElement {
  const navigate = useNavigate()
  const { login, account } = useSession()

  const customers = SEED_ACCOUNTS.filter((a) => a.role === 'CUSTOMER')
  const owners = SEED_ACCOUNTS.filter((a) => a.role === 'MERCHANT_OWNER')

  const pick = (a: SeedAccount) => {
    login(a)
    navigate(a.role === 'CUSTOMER' ? '/app' : '/merchant')
  }

  return (
    <main className="min-h-dvh bg-app">
      <div className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-app px-4 pb-10">
        {/* Bagian atas biru langit ala Tampilan Awal SkyBite */}
        <section className="-mx-4 flex flex-col items-center gap-3 bg-header/70 px-4 pb-10 pt-14 text-center">
          <div className="grid size-16 place-items-center rounded-3xl bg-navy text-white shadow-cta">
            <Drone size={30} />
          </div>
          <div>
            <h1 className="font-heading text-2xl font-extrabold tracking-tight text-ink">
              FoodDrone
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-ink/70">
              Pesan makanan antar-drone di Sukabumi — cepat lewat udara.
            </p>
          </div>
        </section>

        <div className="-mt-5 flex flex-col gap-5">
          {account && (
            <button
              type="button"
              onClick={() => navigate(account.role === 'CUSTOMER' ? '/app' : '/merchant')}
              className="flex w-full items-center gap-3 rounded-card bg-navy p-4 text-left text-white shadow-card-lg"
            >
              <span className="grid size-10 place-items-center rounded-xl bg-white/10">
                <Radio size={18} />
              </span>
              <span className="flex-1">
                <span className="block text-[10px] font-bold uppercase tracking-[0.4px] text-white/60">
                  Lanjutkan sesi
                </span>
                <span className="block text-sm font-semibold">
                  {account.name} — {account.role === 'CUSTOMER' ? 'Pelanggan' : account.merchantName}
                </span>
              </span>
              <ChevronRight size={18} className="text-white/70" />
            </button>
          )}

          <section className="flex flex-col gap-2">
            <h2 className="eyebrow flex items-center gap-2">
              <UserRound size={12} /> Masuk sebagai pelanggan
            </h2>
            {customers.map((a) => (
              <AccountButton key={a.id} account={a} onPick={pick} />
            ))}
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="eyebrow flex items-center gap-2">
              <Store size={12} /> Masuk sebagai owner merchant
            </h2>
            {owners.map((a) => (
              <AccountButton key={a.id} account={a} onPick={pick} />
            ))}
          </section>

          <p className="mt-2 rounded-xl bg-hud/70 p-3 text-[11px] leading-relaxed text-ink-soft">
            Autentikasi Tahap 2 bersifat mock: pilihan akun disimpan di perangkat dan dikirim
            sebagai header <code className="font-semibold text-primary">x-user-id</code>.
          </p>
        </div>
      </div>
    </main>
  )
}
