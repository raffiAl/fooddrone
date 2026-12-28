import type { ReactElement, ReactNode } from 'react'

interface AppScreenProps {
  children: ReactNode
  /** Elemen nav bawah (tab utama) — opsional. */
  nav?: ReactNode
  /** Bar CTA menempel bawah (mis. checkout) — opsional. */
  bottomBar?: ReactNode
}

/**
 * Bingkai aplikasi pelanggan: lebar ponsel (375–430px), di desktop tampil
 * sebagai "perangkat" terpusat. Header halaman dibuat sticky oleh masing-masing
 * halaman di dalam area scroll.
 */
export function AppScreen({ children, nav, bottomBar }: AppScreenProps): ReactElement {
  return (
    <div className="min-h-dvh bg-[#dde4f3]">
      <div className="relative mx-auto flex h-dvh w-full max-w-[430px] flex-col overflow-hidden bg-app shadow-[0_28px_80px_rgba(11,28,48,0.22)] sm:my-4 sm:h-[calc(100dvh-2rem)] sm:max-h-[932px] sm:rounded-[28px]">
        <div className="flex-1 overflow-y-auto overscroll-contain">{children}</div>
        {bottomBar}
        {nav}
      </div>
    </div>
  )
}
