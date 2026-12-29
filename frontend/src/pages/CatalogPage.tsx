import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { RotateCcw, Search, SlidersHorizontal } from 'lucide-react';
import { apiRequest } from '../api/client';
import { PRODUCT_TYPE_LABELS, type CatalogResponse, type Product, type ProductType } from '../types/api';
import { ProductCard } from '../components/ProductCard';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export const CatalogPage: React.FC = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [q, setQ] = useState('');
  const [productType, setProductType] = useState<string>('');
  const [flowerTag, setFlowerTag] = useState<string>('');
  const [priceMin, setPriceMin] = useState<string>('');
  const [priceMax, setPriceMax] = useState<string>('');
  const [isPromo, setIsPromo] = useState(false);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sort, setSort] = useState<'newest' | 'price_asc' | 'price_desc' | 'promo_first' | 'title_asc'>('newest');

  const [items, setItems] = useState<Product[]>([]);
  const [flowerTags, setFlowerTags] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiRequest<CatalogResponse>('/products', {
        params: {
          q: q.trim() || undefined,
          product_type: productType || undefined,
          flower_tag: flowerTag || undefined,
          price_min: priceMin !== '' ? priceMin : undefined,
          price_max: priceMax !== '' ? priceMax : undefined,
          is_promo: isPromo ? true : undefined,
          in_stock_only: inStockOnly ? true : undefined,
          sort,
        },
      });
      setItems(data.items);
      setFlowerTags(data.available_flower_tags);
    } catch {
      showToast('Не удалось загрузить каталог', 'error');
    } finally {
      setLoading(false);
    }
  }, [q, productType, flowerTag, priceMin, priceMax, isPromo, inStockOnly, sort, showToast]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadCatalog();
    }, 220);
    return () => clearTimeout(timer);
  }, [loadCatalog]);

  const resetFilters = () => {
    setQ('');
    setProductType('');
    setFlowerTag('');
    setPriceMin('');
    setPriceMax('');
    setIsPromo(false);
    setInStockOnly(false);
    setSort('newest');
  };

  const handleToggleFav = async (product: Product) => {
    if (!user) {
      showToast('Войдите, чтобы сохранять товары в избранное', 'info');
      navigate('/auth');
      return;
    }
    try {
      if (product.is_favorite) {
        await apiRequest(`/account/favorites/${product.id}`, { method: 'DELETE' });
      } else {
        await apiRequest(`/account/favorites/${product.id}`, { method: 'POST' });
      }
      setItems((prev) =>
        prev.map((p) => (p.id === product.id ? { ...p, is_favorite: !p.is_favorite } : p)),
      );
    } catch {
      showToast('Ошибка обновления избранного', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-moss-700">Ассортимент</p>
          <h1 className="font-display text-4xl font-bold text-moss-900">Каталог букетов и цветов</h1>
        </div>
        <p className="text-sm text-ink/60">Найдено позиций: {items.length}</p>
      </div>

      {/* Filters Panel */}
      <div className="card space-y-4 p-5">
        <div className="grid gap-3 md:grid-cols-12">
          <div className="relative md:col-span-5">
            <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-ink/40" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Поиск по названию, составу (ромашки, розы...)"
              className="input-field pl-10"
            />
          </div>

          <div className="md:col-span-3">
            <select
              value={productType}
              onChange={(e) => setProductType(e.target.value)}
              className="input-field"
              aria-label="Вид товара"
            >
              <option value="">Все категории</option>
              {(Object.keys(PRODUCT_TYPE_LABELS) as ProductType[]).map((t) => (
                <option key={t} value={t}>
                  {PRODUCT_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2 md:col-span-2">
            <input
              type="number"
              min={0}
              value={priceMin}
              onChange={(e) => setPriceMin(e.target.value)}
              placeholder="От ₽"
              className="input-field"
            />
            <input
              type="number"
              min={0}
              value={priceMax}
              onChange={(e) => setPriceMax(e.target.value)}
              placeholder="До ₽"
              className="input-field"
            />
          </div>

          <div className="md:col-span-2">
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as typeof sort)}
              className="input-field"
              aria-label="Сортировка"
            >
              <option value="newest">Сначала новинки</option>
              <option value="promo_first">Сначала акции</option>
              <option value="price_asc">Дешевле</option>
              <option value="price_desc">Дороже</option>
              <option value="title_asc">По названию (А–Я)</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-moss-900/10 pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-ink/60">
              <SlidersHorizontal className="h-3.5 w-3.5" /> Цветы в составе:
            </span>
            <button
              type="button"
              onClick={() => setFlowerTag('')}
              className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                flowerTag === '' ? 'bg-moss-700 text-white' : 'bg-cream text-ink/75 hover:bg-moss-50'
              }`}
            >
              Все
            </button>
            {flowerTags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setFlowerTag(flowerTag === tag ? '' : tag)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  flowerTag === tag ? 'bg-moss-700 text-white' : 'bg-cream text-ink/75 hover:bg-moss-50'
                }`}
              >
                {tag}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-ink/80">
              <input
                type="checkbox"
                checked={isPromo}
                onChange={(e) => setIsPromo(e.target.checked)}
                className="h-4 w-4 rounded accent-moss-700"
              />
              Только акции
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-ink/80">
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={(e) => setInStockOnly(e.target.checked)}
                className="h-4 w-4 rounded accent-moss-700"
              />
              В наличии
            </label>
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 text-xs font-semibold text-moss-700 hover:underline"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Сбросить
            </button>
          </div>
        </div>
      </div>

      {/* Results Grid */}
      {loading ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="card h-96 animate-pulse bg-cream/70" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="card py-16 text-center">
          <p className="font-display text-2xl font-bold text-moss-900">
            По вашему запросу совпадений не найдено. Задайте другие параметры.
          </p>
          <button type="button" onClick={resetFilters} className="btn-secondary mt-4">
            Сбросить фильтры
          </button>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((p) => (
            <ProductCard key={p.id} product={p} onToggleFavorite={handleToggleFav} />
          ))}
        </div>
      )}
    </div>
  );
};
