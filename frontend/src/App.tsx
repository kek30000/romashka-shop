import React, { useEffect } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { CartProvider } from './context/CartContext';
import { ToastProvider } from './context/ToastContext';
import { Layout } from './components/Layout';
import { HomePage } from './pages/HomePage';
import { CatalogPage } from './pages/CatalogPage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { BouquetBuilderPage } from './pages/BouquetBuilderPage';
import { CartCheckoutPage } from './pages/CartCheckoutPage';
import { PromosPage } from './pages/PromosPage';
import { AboutStorePage } from './pages/AboutStorePage';
import { AuthPage } from './pages/AuthPage';
import { AccountPage } from './pages/AccountPage';
import { FloristPage } from './pages/FloristPage';
import { ManagerPage } from './pages/ManagerPage';
import type { UserRole } from './types/api';

const RoleRoute: React.FC<{ roles: UserRole[]; children: React.ReactElement }> = ({ roles, children }) => {
  const { user, loading } = useAuth();
  if (loading) return <div className="card h-64 animate-pulse bg-cream/60" />;
  if (!user) return <Navigate to="/auth" replace />;
  if (!roles.includes(user.role)) {
    return (
      <div className="card mx-auto max-w-lg space-y-4 py-14 text-center">
        <ShieldAlert className="mx-auto h-10 w-10 text-blush-500" />
        <h1 className="font-display text-3xl font-bold text-moss-900">Доступ запрещён</h1>
        <p className="text-sm text-ink/65">Этот раздел доступен только сотрудникам магазина с приватным доступом.</p>
        <Link to="/" className="btn-primary">
          На главную
        </Link>
      </div>
    );
  }
  return children;
};

const ScrollToTop: React.FC = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [pathname]);
  return null;
};

export const App: React.FC = () => {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <ToastProvider>
        <AuthProvider>
          <CartProvider>
            <Layout>
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/catalog" element={<CatalogPage />} />
                <Route path="/catalog/:id" element={<ProductDetailPage />} />
                <Route path="/builder" element={<BouquetBuilderPage />} />
                <Route path="/cart" element={<CartCheckoutPage />} />
                <Route path="/promos" element={<PromosPage />} />
                <Route path="/about" element={<AboutStorePage />} />
                <Route path="/auth" element={<AuthPage />} />
                <Route
                  path="/account"
                  element={
                    <RoleRoute roles={['customer', 'florist', 'manager']}>
                      <AccountPage />
                    </RoleRoute>
                  }
                />
                <Route
                  path="/florist"
                  element={
                    <RoleRoute roles={['florist', 'manager']}>
                      <FloristPage />
                    </RoleRoute>
                  }
                />
                <Route
                  path="/manager"
                  element={
                    <RoleRoute roles={['manager']}>
                      <ManagerPage />
                    </RoleRoute>
                  }
                />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Layout>
          </CartProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
};

export default App;
