import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.jsx';
import Navbar from './components/Navbar.jsx';
import Footer from './components/Footer.jsx';
import HomePage from './pages/HomePage.jsx';
import CatalogPage from './pages/CatalogPage.jsx';
import MaterialDetailPage from './pages/MaterialDetailPage.jsx';
import CartCheckoutPage from './pages/CartCheckoutPage.jsx';
import LibraryPage from './pages/LibraryPage.jsx';
import ProtectedReaderPage from './pages/ProtectedReaderPage.jsx';
import MockTestPortalPage from './pages/MockTestPortalPage.jsx';
import ExamRunnerPage from './pages/ExamRunnerPage.jsx';
import AdminDashboardPage from './pages/AdminDashboardPage.jsx';
import { LoginPage, RegisterPage } from './pages/AuthPages.jsx';
import { PrivacyPolicyPage, TermsPage, RefundPolicyPage, ContactSupportPage } from './pages/PolicyPages.jsx';

export default function App() {
  // Persist capture-shortcut lock across route changes (e.g., Library -> another PDF/PPT)
  useEffect(() => {
    const onKey = (e) => {
      const k = e.key.toLowerCase();
      if (
        e.key === 'PrintScreen' ||
        e.key === 'F12' ||
        e.key === 'Meta' ||
        e.metaKey ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && ['i', 'j', 'c', 's', '3', '4', '5'].includes(k))
      ) {
        try {
          sessionStorage.setItem('nise_capture_lock', '1');
        } catch {
          // ignore
        }
      }
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('keyup', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('keyup', onKey, true);
    };
  }, []);

  return (
    <AuthProvider>
      <BrowserRouter>
        <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
          <Navbar />
          <main style={{ flex: 1 }}>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/catalog" element={<CatalogPage />} />
              <Route path="/materials/:slug" element={<MaterialDetailPage />} />
              <Route path="/cart" element={<CartCheckoutPage mode="cart" />} />
              <Route path="/checkout" element={<CartCheckoutPage mode="checkout" />} />
              <Route path="/library" element={<LibraryPage />} />
              <Route path="/reader/:materialId" element={<ProtectedReaderPage />} />
              <Route path="/mock-test" element={<MockTestPortalPage />} />
              <Route path="/mock-test/:examId/take" element={<ExamRunnerPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/admin" element={<AdminDashboardPage />} />
              <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
              <Route path="/terms" element={<TermsPage />} />
              <Route path="/refund-policy" element={<RefundPolicyPage />} />
              <Route path="/contact" element={<ContactSupportPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </main>
          <Footer />
        </div>
      </BrowserRouter>
    </AuthProvider>
  );
}
