import type { ReactElement } from 'react'
import { NavLink } from 'react-router'
import { Home, ClipboardList, Ticket, UserRound } from 'lucide-react'

const NAV_ITEMS = [
  { to: '/app', label: 'Beranda', icon: Home, end: true },
  { to: '/app/orders', label: 'Pesanan', icon: ClipboardList, end: false },
  { to: '/app/promo', label: 'Promo', icon: Ticket, end: false },
  { to: '/app/akun', label: 'Akun Saya', icon: UserRound, end: false },
]

/** Bottom navigation 4 tab khas SkyBite — blur biru muda, item aktif berpill. */
export function BottomNav(): ReactElement {
  return (
    <nav
      aria-label="Navigasi utama"
      className="z-30 border-t border-white/50 bg-nav/60 px-1 pb-2 pt-1 backdrop-blur-xl"
    >
      <ul className="flex items-center justify-around">
        {NAV_ITEMS.map((item) => (
          <li key={item.to}>
            <NavLink
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                isActive
                  ? 'flex min-h-12 min-w-16 flex-col items-center justify-center gap-0.5 rounded-[10px] bg-pill px-2 py-1.5 text-ink'
                  : 'flex min-h-12 min-w-16 flex-col items-center justify-center gap-0.5 rounded-[10px] px-2 py-1.5 text-ink-soft'
              }
            >
              {({ isActive }) => (
                <>
                  <item.icon size={18} strokeWidth={isActive ? 2.4 : 2} />
                  <span className="text-[10px] font-bold uppercase tracking-[0.4px]">{item.label}</span>
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
