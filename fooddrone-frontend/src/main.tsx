import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  MutationCache,
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query'
import { BrowserRouter } from 'react-router'
import { App } from './App'
import { SessionProvider } from './hooks/useSession'
import { ToastProvider } from './hooks/useToast'
import { ApiError, clearStoredUserId } from './api/client'
import './index.css'

/**
 * Galat autentikasi (MISSING_AUTH / FORBIDDEN) dari API apa pun → sesi dianggap
 * mati: bersihkan pilihan akun dan kembali ke pemilih akun (aturan Bagian 4.6).
 */
function handleAuthError(err: unknown): void {
  if (err instanceof ApiError && (err.code === 'MISSING_AUTH' || err.code === 'FORBIDDEN')) {
    clearStoredUserId()
    if (window.location.pathname !== '/') window.location.replace('/')
  }
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      staleTime: 5_000,
    },
    mutations: {
      retry: 0,
    },
  },
  queryCache: new QueryCache({ onError: handleAuthError }),
  mutationCache: new MutationCache({ onError: handleAuthError }),
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <SessionProvider>
          <BrowserRouter>
            <App />
          </BrowserRouter>
        </SessionProvider>
      </ToastProvider>
    </QueryClientProvider>
  </StrictMode>,
)
