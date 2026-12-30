import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Heart, Minus, Plus, Share2, ShoppingBag } from 'lucide-react';
import { apiRequest } from '../api/client';
import { formatRub, PRODUCT_TYPE_LABELS, type Product } from '../types/api';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { OptimizedImage } from '../components/OptimizedImage';

export const ProductDetailPage: React.FC = () => {
  const { id } = useParams();
  const { addProduct } = useCart();
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [product, setProduct] = useState<Product | null>(null);
  const [qty, setQty] = useState(1);
  const [notFound, setNotFound] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    apiRequest<Product>(`/products/${id}`)
      .then((data) => {
        setProduct(data);
        setNotFound(false);
      })
      .catch(() => setNotFound(true))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <div className="card h-96 animate-pulse bg-cream/60" />;

  if (notFound || !product) {
    return (
      <div className="card py-16 text-center">
        <h1 className="font-display text-3xl font-bold text-moss-900">Объявление больше не доступно</h1>
        <p className="mt-2 text-sm text-ink/60">Товар был снят с публикации или удалён.</p>
        <Link to="/catalog" className="btn-primary mt-6">
          Вернуться в каталог
        </Link>
      </div>
    );
  }

  const handleToggleFav = async () => {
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
      setProduct({ ...product, is_favorite: !product.is_favorite });
    } catch {
      showToast('Не удалось обновить избранное', 'error');
    }
  };

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      showToast('Ссылка на товар скопирована');
    } catch {
      showToast(window.location.href, 'info');
    }
  };

  return (
    <div className="space-y-6">
      <Link to="/catalog" className="inline-flex items-center gap-1.5 text-sm font-semibold text-moss-700 hover:underline">
        <ArrowLeft className="h-4 w-4" /> Назад в каталог
      </Link>

      <div className="card grid gap-8 overflow-hidden p-6 md:grid-cols-12 md:p-8">
        <div className="relative overflow-hidden rounded-2xl bg-cream md:col-span-6">
          <OptimizedImage
            src={product.image_url}
            alt={product.title}
            width={640}
            height={640}
            priority
            sizes="(max-width: 768px) 92vw, 540px"
            className={`aspect-square w-full object-cover ${!product.in_stock ? 'opacity-75 grayscale-[50%]' : ''}`}
          />
          {!product.in_stock && (
            <div className="absolute inset-0 flex items-center justify-center bg-ink/35">
              <span className="rounded-full bg-white px-5 py-2 text-sm font-bold uppercase tracking-wider">
                Нет в наличии
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-col justify-between space-y-6 md:col-span-6">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="badge bg-moss-50 text-moss-800">
                {PRODUCT_TYPE_LABELS[product.product_type] ?? product.product_type}
              </span>
              {product.is_promo && <span className="badge bg-blush-500 text-white">Акционное предложение</span>}
              {product.is_low_stock && product.in_stock && (
                <span className="badge bg-chamomile-100 text-moss-900">Осталось всего {product.stock_qty} шт.</span>
              )}
            </div>

            <h1 className="font-display text-4xl font-bold leading-tight text-moss-900">{product.title}</h1>
            <p className="text-sm leading-relaxed text-ink/75">{product.description}</p>

            {product.flower_composition.length > 0 && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-ink/50">Состав</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {product.flower_composition.map((f) => (
                    <span key={f} className="rounded-full bg-cream px-3 py-1 text-xs font-medium text-moss-800">
                      {f}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="rounded-2xl bg-linen p-4">
              <div className="flex items-baseline gap-3">
                <span className="text-3xl font-bold text-moss-900">{formatRub(product.effective_price)}</span>
                {product.is_promo && product.promo_price !== null && product.promo_price < product.price && (
                  <span className="text-base text-ink/40 line-through">{formatRub(product.price)}</span>
                )}
              </div>
              <p className="mt-1 text-xs text-ink/60">
                {product.in_stock ? `Доступно для заказа: ${product.stock_qty} шт.` : 'Временно нет в наличии'}
              </p>
            </div>
          </div>

          <div className="space-y-3">
            {product.in_stock && (
              <div className="flex flex-wrap items-center gap-3">
                <div className="inline-flex items-center rounded-full border border-moss-900/15 bg-white p-1">
                  <button
                    type="button"
                    onClick={() => setQty((q) => Math.max(1, q - 1))}
                    className="rounded-full p-2 hover:bg-cream"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="w-10 text-center text-sm font-bold">{qty}</span>
                  <button
                    type="button"
                    onClick={() => setQty((q) => Math.min(product.stock_qty, q + 1))}
                    className="rounded-full p-2 hover:bg-cream"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    addProduct(product, qty);
                    showToast(`«${product.title}» (${qty} шт.) добавлен в корзину`);
                  }}
                  className="btn-primary flex-1 py-3"
                >
                  <ShoppingBag className="h-4 w-4" />
                  Добавить в корзину — {formatRub(product.effective_price * qty)}
                </button>
              </div>
            )}

            <div className="flex gap-2">
              <button type="button" onClick={handleToggleFav} className="btn-secondary flex-1">
                <Heart className={`h-4 w-4 ${product.is_favorite ? 'fill-blush-500 text-blush-500' : ''}`} />
                {product.is_favorite ? 'В избранном' : 'В избранное'}
              </button>
              <button type="button" onClick={handleShare} className="btn-secondary">
                <Share2 className="h-4 w-4" />
                Поделиться
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
