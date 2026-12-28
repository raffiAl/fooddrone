import type { ReactElement } from 'react'
import { Navigate, Route, Routes, Outlet } from 'react-router'
import { useSession } from './hooks/useSession'
import { CartProvider } from './hooks/useCart'
import { BottomNav } from './components/layout/BottomNav'
import { AppScreen } from './components/layout/AppScreen'
import { AccountPickerPage } from './pages/AccountPickerPage'
import { HomePage } from './pages/app/HomePage'
import { MerchantDetailPage } from './pages/app/MerchantDetailPage'
import { CheckoutPage } from './pages/app/CheckoutPage'
import { PaymentPage } from './pages/app/PaymentPage'
import { OrdersPage } from './pages/app/OrdersPage'
import { OrderDetailPage } from './pages/app/OrderDetailPage'
import { TrackingPage } from './pages/app/TrackingPage'
import { PromoPage } from './pages/app/PromoPage'
import { AccountPage } from './pages/app/AccountPage'
import { MerchantPanelPage } from './pages/merchant/MerchantPanelPage'

/** Guard: hanya pelanggan yang boleh membuka /app/**. */
function CustomerGuard(): ReactElement {
  const { account } = useSession()
  if (!account || account.role !== 'CUSTOMER') return <Navigate to="/" replace />
  return (
    <CartProvider userId={account.id}>
      <Outlet />
    </CartProvider>
  )
}

/** Halaman tab utama — dengan bottom navigation. */
function NavScreen(): ReactElement {
  return (
    <AppScreen nav={<BottomNav />}>
      <Outlet />
    </AppScreen>
  )
}

/** Halaman sub (detail/checkout/tracking) — tanpa bottom navigation. */
function SubScreen(): ReactElement {
  return (
    <AppScreen>
      <Outlet />
    </AppScreen>
  )
}

export function App(): ReactElement {
  return (
    <Routes>
      <Route index element={<AccountPickerPage />} />

      <Route path="/app" element={<CustomerGuard />}>
        <Route element={<NavScreen />}>
          <Route index element={<HomePage />} />
          <Route path="orders" element={<OrdersPage />} />
          <Route path="promo" element={<PromoPage />} />
          <Route path="akun" element={<AccountPage />} />
        </Route>
        <Route element={<SubScreen />}>
          <Route path="merchant/:merchantId" element={<MerchantDetailPage />} />
          <Route path="checkout" element={<CheckoutPage />} />
          <Route path="payment/:transactionId" element={<PaymentPage />} />
          <Route path="orders/:transactionId" element={<OrderDetailPage />} />
          <Route path="tracking/:transactionId" element={<TrackingPage />} />
        </Route>
      </Route>

      <Route path="/merchant" element={<MerchantPanelPage />} />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
