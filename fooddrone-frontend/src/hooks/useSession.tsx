import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import type { ReactElement } from 'react'
import { findAccountById, type SeedAccount } from '../lib/accounts'

interface SessionContextValue {
  account: SeedAccount | null
  login: (account: SeedAccount) => void
  logout: () => void
}

const SessionContext = createContext<SessionContextValue | null>(null)

export function SessionProvider({ children }: { children: ReactNode }): ReactElement {
  const [account, setAccount] = useState<SeedAccount | null>(() =>
    findAccountById(localStorage.getItem('fooddrone.session.userId')),
  )

  const login = useCallback((next: SeedAccount) => {
    localStorage.setItem('fooddrone.session.userId', next.id)
    setAccount(next)
  }, [])

  const logout = useCallback(() => {
    localStorage.removeItem('fooddrone.session.userId')
    setAccount(null)
  }, [])

  const value = useMemo(
    () => ({ account, login, logout }),
    [account, login, logout],
  )

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext)
  if (!ctx) throw new Error('useSession harus dipakai di dalam <SessionProvider>')
  return ctx
}
