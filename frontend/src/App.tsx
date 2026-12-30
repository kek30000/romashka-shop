import React, { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { CartProvider } from './context/CartContext';
import { ToastProvider } from './context/ToastContext';
import { Layout } from './components/Layout';
import { HomePage } from './pages/HomePage';
import type { UserRole } from './types/api';

const CatalogPage = lazy(() => import('./pages/CatalogPage').then((m) => ({ default: m.CatalogPage })));
const ProductDetailPage = lazy(() =>
  import('./pages/ProductDetailPage').then((m) => ({ default: m.ProductDetailPage })),
);
const BouquetBuilderPage = lazy(() =>
  import('./pages/BouquetBuilderPage').then((m) => ({ default: m.BouquetBuilderPage })),
);
const CartCheckoutPage = lazy(() =>
  import('./pages/CartCheckoutPage').then((m) => ({ default: m.CartCheckoutPage })),
);
const PromosPage = lazy(() => import('./pages/PromosPage').then((m) => ({ default: m.PromosPage })));
const AboutStorePage = lazy(() =>
  import('./pages/AboutStorePage').then((m) => ({ default: m.AboutStorePage })),
);
const AuthPage = lazy(() => import('./pages/AuthPage').then((m) => ({ default: m.AuthPage })));
const AccountPage = lazy(() => import('./pages/AccountPage').then((m) => ({ default: m.AccountPage })));
const FloristPage = lazy(() => import('./pages/FloristPage').then((m) => ({ default: m.FloristPage })));
const ManagerPage = lazy(() => import('./pages/ManagerPage').then((m) => ({ default: m.ManagerPage })));

const PageLoader: React.FC = () => <div className="card h-72 animate-pulse bg-cream/60" />;

const RoleRoute: React.FC<{ roles: UserRole[]; children: React.ReactElement }> = ({ roles, children }) => {
  const { user, loading } = useAuth();
  if (loading) return <PageLoader />;
  if (!user) return <Navigate to="/auth" replace />;
  if (!roles.includes(user.role)) {
    return (
      <div className="card mx-auto max-w-lg space-y-4 py-14 text-center">
        <ShieldAlert className="mx-auto h-10 w-10 text-blush-600" />
        <h1 className="font-display text-3xl font-bold text-moss-900">Доступ запрещён</h1>
        <p className="text-sm text-ink/75">Этот раздел доступен только сотрудникам магазина с приватным доступом.</p>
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
              <Suspense fallback={<PageLoader />}>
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
              </Suspense>
            </Layout>
          </CartProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
};

export default App;
