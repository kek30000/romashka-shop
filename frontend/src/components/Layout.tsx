import React from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  Bell,
  Briefcase,
  Flower2,
  Home,
  Info,
  LogOut,
  ShoppingBag,
  Sparkles,
  Store,
  Tag,
  User as UserIcon,
  Wand2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';

const navItemCls = ({ isActive }: { isActive: boolean }) =>
  `inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition ${
    isActive
      ? 'bg-moss-700 text-white shadow-sm'
      : 'text-ink/80 hover:bg-moss-50 hover:text-moss-800'
  }`;

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, unreadNotifications, logout } = useAuth();
  const { totalCount } = useCart();
  const location = useLocation();

  return (
    <div className="flex min-h-screen flex-col bg-linen pb-16 md:pb-0">
      {/* Top Desktop & Mobile Header */}
      <header className="sticky top-0 z-40 border-b border-moss-900/10 bg-linen/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link to="/" className="group flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-moss-700 text-chamomile-300 shadow-sm transition group-hover:scale-105">
              <Flower2 className="h-5 w-5" />
            </span>
            <div>
              <span className="font-display block text-2xl font-bold leading-none tracking-tight text-moss-900">
                Ромашка
              </span>
              <span className="block text-[11px] font-semibold uppercase tracking-[0.16em] text-moss-800">
                цветочная мастерская
              </span>
            </div>
          </Link>

          <nav className="hidden items-center gap-1 lg:flex">
            <NavLink to="/" end className={navItemCls}>
              Главная
            </NavLink>
            <NavLink to="/catalog" className={navItemCls}>
              Каталог
            </NavLink>
            <NavLink to="/builder" className={navItemCls}>
              <Wand2 className="h-3.5 w-3.5" />
              Конструктор
            </NavLink>
            <NavLink to="/promos" className={navItemCls}>
              Акции
            </NavLink>
            <NavLink to="/about" className={navItemCls}>
              О магазине
            </NavLink>
            {(user?.role === 'florist' || user?.role === 'manager') && (
              <NavLink to="/florist" className={navItemCls}>
                <Sparkles className="h-3.5 w-3.5" />
                Флорист
              </NavLink>
            )}
            {user?.role === 'manager' && (
              <NavLink to="/manager" className={navItemCls}>
                <Briefcase className="h-3.5 w-3.5" />
                Управляющий
              </NavLink>
            )}
          </nav>

          <div className="flex items-center gap-2">
            <Link
              to="/cart"
              aria-label={totalCount > 0 ? `Корзина, товаров: ${totalCount}` : 'Корзина'}
              className="relative inline-flex items-center gap-2 rounded-full border border-moss-900/15 bg-white px-3.5 py-2 text-sm font-semibold text-moss-900 transition hover:border-moss-700/40 hover:bg-moss-50"
            >
              <ShoppingBag className="h-4 w-4 text-moss-700" />
              <span className="hidden sm:inline">Корзина</span>
              {totalCount > 0 && (
                <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-chamomile-500 px-1.5 text-xs font-bold text-moss-900">
                  {totalCount}
                </span>
              )}
            </Link>

            {user ? (
              <div className="flex items-center gap-1.5">
                <Link
                  to="/account"
                  aria-label={`Личный кабинет — ${user.first_name}`}
                  className="relative inline-flex items-center gap-2 rounded-full bg-moss-50 px-3.5 py-2 text-sm font-semibold text-moss-800 transition hover:bg-moss-100"
                >
                  <UserIcon className="h-4 w-4" />
                  <span className="hidden max-w-[110px] truncate sm:inline">{user.first_name}</span>
                  {unreadNotifications > 0 && (
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-blush-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                      <Bell className="h-2.5 w-2.5" />
                      {unreadNotifications}
                    </span>
                  )}
                </Link>
                <button
                  type="button"
                  onClick={logout}
                  title="Выйти"
                  aria-label="Выйти из аккаунта"
                  className="rounded-full p-2 text-ink/70 transition hover:bg-blush-50 hover:text-blush-600"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <Link to="/auth" className="btn-primary px-4 py-2 text-xs sm:text-sm">
                Войти
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8">{children}</main>

      {/* Footer */}
      <footer className="mt-12 border-t border-moss-900/10 bg-cream/60 py-8">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-4 px-4 text-sm text-ink/70 sm:flex-row sm:items-center sm:px-6">
          <div className="flex items-center gap-2">
            <Flower2 className="h-4 w-4 text-moss-700" />
            <span className="font-semibold text-moss-900">Цветочная мастерская «Ромашка»</span>
            <span className="text-ink/40">•</span>
            <span>SDD Full-Stack Pet Project (FastAPI + PostgreSQL + React)</span>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <Link to="/catalog" className="hover:text-moss-800">
              Каталог
            </Link>
            <Link to="/builder" className="hover:text-moss-800">
              Конструктор букетов
            </Link>
            <Link to="/promos" className="hover:text-moss-800">
              Акции
            </Link>
            <Link to="/about" className="hover:text-moss-800">
              Контакты и реквизиты
            </Link>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Navigation (per original UI mockups) */}
      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-moss-900/10 bg-white/95 px-1 py-1.5 backdrop-blur-md lg:hidden">
        {[
          { to: '/', label: 'Главная', icon: Home },
          { to: '/catalog', label: 'Каталог', icon: Store },
          { to: '/builder', label: 'Букет', icon: Wand2 },
          { to: '/promos', label: 'Акции', icon: Tag },
          {
            to: user ? (user.role === 'manager' ? '/manager' : user.role === 'florist' ? '/florist' : '/account') : '/about',
            label: user ? 'Кабинет' : 'О нас',
            icon: user ? UserIcon : Info,
          },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = tab.to === '/' ? location.pathname === '/' : location.pathname.startsWith(tab.to);
          return (
            <Link
              key={tab.to}
              to={tab.to}
              className={`flex flex-col items-center gap-0.5 rounded-xl py-1 text-[11px] font-medium ${
                active ? 'text-moss-800' : 'text-ink/75'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
};
