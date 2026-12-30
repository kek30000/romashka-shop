import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Clock, ShieldCheck, Sparkles, Star, Truck, Wand2 } from 'lucide-react';
import { apiRequest, getStoredToken } from '../api/client';
import type { Product, Promo, StoreInfo } from '../types/api';
import { ProductCard } from '../components/ProductCard';
import { OptimizedImage } from '../components/OptimizedImage';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export const HomePage: React.FC = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [featured, setFeatured] = useState<Product[]>([]);
  const [promos, setPromos] = useState<Promo[]>([]);
  const [store, setStore] = useState<StoreInfo | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = getStoredToken();
    const fetchHome = token
      ? apiRequest<{ featured: Product[]; promos: Promo[]; store: StoreInfo | null }>('/home')
      : fetch('/api/v1/home', { mode: 'cors', credentials: 'omit' }).then((r) => {
          if (!r.ok) throw new Error('home fetch failed');
          return r.json() as Promise<{ featured: Product[]; promos: Promo[]; store: StoreInfo | null }>;
        });

    fetchHome
      .then((data) => {
        setFeatured(data.featured);
        setPromos(data.promos);
        setStore(data.store);
      })
      .catch(() => showToast('Не удалось загрузить витрину', 'error'))
      .finally(() => setLoading(false));
  }, [showToast]);

  const handleToggleFav = async (product: Product) => {
    if (!user) {
      showToast('Войдите, чтобы добавлять товары в избранное', 'info');
      navigate('/auth');
      return;
    }
    try {
      if (product.is_favorite) {
        await apiRequest(`/account/favorites/${product.id}`, { method: 'DELETE' });
      } else {
        await apiRequest(`/account/favorites/${product.id}`, { method: 'POST' });
      }
      setFeatured((prev) =>
        prev.map((p) => (p.id === product.id ? { ...p, is_favorite: !p.is_favorite } : p)),
      );
    } catch {
      showToast('Не удалось обновить избранное', 'error');
    }
  };

  return (
    <div className="space-y-12">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-[2rem] border border-moss-900/10 bg-gradient-to-br from-moss-800 via-moss-700 to-moss-900 px-6 py-10 text-white shadow-soft sm:px-10 sm:py-14">
        <div className="grid items-center gap-8 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-medium text-chamomile-300 backdrop-blur-sm">
              <Sparkles className="h-3.5 w-3.5" />
              Свежие поставки каждое утро • Авторская флористика
            </div>
            <h1 className="font-display text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
              Букеты с характером — готовые или{' '}
              <span className="italic text-chamomile-300">собранные вами</span>
            </h1>
            <p className="max-w-xl text-sm leading-relaxed text-white/80 sm:text-base">
              Выбирайте готовые композиции в коробках и корзинах или соберите свой уникальный букет в
              онлайн-конструкторе с точным учётом остатков, упаковкой и открыткой от руки.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                to="/builder"
                className="inline-flex items-center gap-2 rounded-full bg-chamomile-500 px-6 py-3 text-sm font-bold text-moss-900 shadow-sm transition hover:bg-chamomile-300"
              >
                <Wand2 className="h-4 w-4" />
                Собрать свой букет
              </Link>
              <Link
                to="/catalog"
                className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-6 py-3 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/20"
              >
                Открыть каталог
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
            <div className="flex min-h-[24px] flex-wrap items-center gap-5 pt-2 text-xs text-white/90">
              {store ? (
                <>
                  <span className="inline-flex items-center gap-1.5">
                    <Star className="h-4 w-4 fill-chamomile-300 text-chamomile-300" />
                    <strong className="text-white">{store.average_rating.toFixed(1)}</strong> (
                    {store.reviews_count}{' '}
                    {store.reviews_count % 10 === 1 && store.reviews_count % 100 !== 11
                      ? 'отзыв'
                      : store.reviews_count % 10 >= 2 &&
                          store.reviews_count % 10 <= 4 &&
                          (store.reviews_count % 100 < 10 || store.reviews_count % 100 >= 20)
                        ? 'отзыва'
                        : 'отзывов'}
                    )
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-chamomile-300" />
                    {store.working_hours}
                  </span>
                </>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-white/75">
                  <Clock className="h-3.5 w-3.5 text-chamomile-300" />
                  Ежедневно с 08:00 до 22:00
                </span>
              )}
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="relative mx-auto max-w-sm">
              <div className="aspect-square overflow-hidden rounded-3xl border-4 border-white/15 bg-moss-900/30 shadow-2xl">
                <OptimizedImage
                  src="/images/bouquet-chamomile.jpg"
                  alt="Фирменный букет из ромашек"
                  width={640}
                  height={640}
                  sizes="(max-width: 640px) 88vw, 384px"
                  priority
                  className="aspect-square h-full w-full object-cover"
                />
              </div>
              <div className="absolute -bottom-4 -left-4 rounded-2xl border border-moss-900/10 bg-white px-4 py-3 text-ink shadow-soft">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-moss-800">Хит недели</p>
                <p className="font-display text-lg font-bold text-moss-900">Полевое утро</p>
                <p className="text-xs font-semibold text-blush-600">2 790 ₽ вместо 3 200 ₽</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Value Pillars */}
      <section className="grid gap-4 sm:grid-cols-3">
        {[
          {
            icon: Truck,
            title: 'Доставка и самовывоз',
            desc: 'Бережная доставка 500 ₽, бесплатно при заказе от 5 000 ₽ или самовывоз к точному часу.',
          },
          {
            icon: Wand2,
            title: 'Живой конструктор',
            desc: 'Подбирайте цветы, обёртку, топперы и текст открытки с мгновенной проверкой наличия.',
          },
          {
            icon: ShieldCheck,
            title: 'Гибкая оплата',
            desc: 'Предоплата от 30% или полная оплата с электронным чеком и прозрачной политикой возврата.',
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.title} className="card flex items-start gap-3.5 p-5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-moss-50 text-moss-700">
                <Icon className="h-5 w-5" />
              </span>
              <div>
                <h2 className="font-display text-xl font-bold text-moss-900">{item.title}</h2>
                <p className="mt-1 text-xs leading-relaxed text-ink/75">{item.desc}</p>
              </div>
            </div>
          );
        })}
      </section>

      {/* Featured Bouquets */}
      <section className="space-y-5">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-moss-700">Витрина</p>
            <h2 className="font-display text-3xl font-bold text-moss-900 sm:text-4xl">
              Готовые букеты и композиции
            </h2>
          </div>
          <Link
            to="/catalog"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-moss-700 hover:text-moss-900"
          >
            Весь каталог <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {loading ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="card h-96 animate-pulse bg-cream/70" />
            ))}
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {featured.map((p) => (
              <ProductCard key={p.id} product={p} onToggleFavorite={handleToggleFav} />
            ))}
          </div>
        )}
      </section>

      {/* Active Promos */}
      {promos.length > 0 && (
        <section className="space-y-5">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blush-600">Спецпредложения</p>
              <h2 className="font-display text-3xl font-bold text-moss-900 sm:text-4xl">Акции и новости</h2>
            </div>
            <Link to="/promos" className="inline-flex items-center gap-1.5 text-sm font-semibold text-moss-700">
              Все акции <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {promos.map((pr) => (
              <div key={pr.id} className="card flex flex-col justify-between p-5">
                <div>
                  {pr.badge_text && (
                    <span className="badge mb-3 bg-chamomile-100 text-moss-900">{pr.badge_text}</span>
                  )}
                  <h3 className="font-display text-2xl font-bold leading-snug text-moss-900">{pr.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink/70">{pr.description}</p>
                </div>
                <Link
                  to="/catalog"
                  className="mt-4 inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-moss-700 hover:text-moss-900"
                >
                  К предложениям <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
