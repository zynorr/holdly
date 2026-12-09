import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/holdly/AppShell';
import { buttonClasses } from './components/ui/button';
import { AdminPage } from './pages/AdminPage';
import { CashoutPage } from './pages/CashoutPage';
import { ClientStatusPage } from './pages/ClientStatusPage';
import { CreateDealPage } from './pages/CreateDealPage';
import { CreatorDealDetailPage } from './pages/CreatorDealDetailPage';
import { DashboardPage } from './pages/DashboardPage';
import { DemoGalleryPage } from './pages/DemoGalleryPage';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { MockCheckoutPage } from './pages/MockCheckoutPage';
import { PublicDealPage } from './pages/PublicDealPage';
import { ReceiptPage } from './pages/ReceiptPage';

function NotFoundPage() {
  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-16 space-y-5">
      <p className="text-xs font-mono-tabular uppercase tracking-[0.08em] text-[#574E47]">
        404 · Route unavailable
      </p>
      <h1 className="font-display text-4xl sm:text-5xl font-extrabold text-[#14100E]">
        Page not found
      </h1>
      <p className="text-sm text-[#574E47] leading-relaxed">
        That Holdly preview route does not exist. Jump back to the landing page or open the 8-state
        demo gallery.
      </p>
      <div className="flex flex-wrap gap-3">
        <Link to="/" className={buttonClasses('primary', 'md')}>
          Go home
        </Link>
        <Link to="/demo" className={buttonClasses('outline', 'md')}>
          Open demo gallery
        </Link>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppShell>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/deals/new" element={<CreateDealPage />} />
          <Route path="/deals/:id" element={<CreatorDealDetailPage />} />
          <Route path="/deals/:id/receipt" element={<ReceiptPage />} />
          <Route path="/deals/:id/cashout" element={<CashoutPage />} />
          <Route path="/d/:token" element={<PublicDealPage />} />
          <Route path="/d/:token/pay" element={<MockCheckoutPage />} />
          <Route path="/d/:token/status" element={<ClientStatusPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="/demo" element={<DemoGalleryPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </AppShell>
    </BrowserRouter>
  );
}
