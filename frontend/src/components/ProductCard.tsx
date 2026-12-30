import React from 'react';
import { Link } from 'react-router-dom';
import { Heart, Share2, ShoppingBag } from 'lucide-react';
import { formatRub, PRODUCT_TYPE_LABELS, type Product } from '../types/api';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { OptimizedImage } from './OptimizedImage';

interface ProductCardProps {
  product: Product;
  onToggleFavorite?: (product: Product) => void;
}

export const ProductCard: React.FC<ProductCardProps> = ({ product, onToggleFavorite }) => {
  const { addProduct } = useCart();
  const { showToast } = useToast();

  const handleShare = async (e: React.MouseEvent) => {
    e.preventDefault();
    const url = `${window.location.origin}/catalog/${product.id}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast('Ссылка на товар скопирована');
    } catch {
      showToast(`Ссылка: ${url}`, 'info');
    }
  };

  const handleAdd = (e: React.MouseEvent) => {
    e.preventDefault();
    if (!product.in_stock) return;
    addProduct(product, 1);
    showToast(`«${product.title}» добавлен в корзину`);
  };

  return (
    <div className="card group flex flex-col overflow-hidden transition duration-200 hover:-translate-y-0.5 hover:shadow-soft">
      <Link to={`/catalog/${product.id}`} className="relative block aspect-square overflow-hidden bg-cream">
        <OptimizedImage
          src={product.image_url}
          alt={product.title}
          width={640}
          height={640}
          className={`h-full w-full object-cover transition duration-500 group-hover:scale-105 ${
            !product.in_stock ? 'opacity-75 grayscale-[50%]' : ''
          }`}
        />

        {/* Top badges */}
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          {product.is_promo && (
            <span className="badge bg-blush-600 text-white shadow-sm">Акция</span>
          )}
          <span className="badge bg-white/95 text-moss-900 backdrop-blur-sm">
            {PRODUCT_TYPE_LABELS[product.product_type] ?? product.product_type}
          </span>
        </div>

        {/* Action buttons: Favorite & Share */}
        <div className="absolute right-3 top-3 flex flex-col gap-1.5">
          {onToggleFavorite && (
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                onToggleFavorite(product);
              }}
              aria-label={product.is_favorite ? 'Убрать из избранного' : 'Добавить в избранное'}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-white/95 text-ink/80 shadow-sm backdrop-blur-sm transition hover:scale-110 hover:text-blush-600"
            >
              <Heart
                className={`h-4 w-4 ${
                  product.is_favorite ? 'fill-blush-600 text-blush-600' : 'fill-none'
                }`}
              />
            </button>
          )}
          <button
            type="button"
            onClick={handleShare}
            aria-label="Поделиться ссылкой на товар"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/95 text-ink/80 shadow-sm backdrop-blur-sm transition hover:scale-110 hover:text-moss-800"
          >
            <Share2 className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Out of stock overlay (per U-01.002) */}
        {!product.in_stock && (
          <div className="absolute inset-0 flex items-center justify-center bg-ink/40 backdrop-blur-[1px]">
            <span className="rounded-full bg-white px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-ink shadow">
              Нет в наличии
            </span>
          </div>
        )}
      </Link>

      <div className="flex flex-1 flex-col p-4">
        <Link
          to={`/catalog/${product.id}`}
          className="font-display text-xl font-semibold leading-snug text-moss-900 hover:text-moss-700"
        >
          {product.title}
        </Link>
        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink/75">{product.description}</p>

        {product.flower_composition.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1">
            {product.flower_composition.slice(0, 3).map((tag) => (
              <span key={tag} className="rounded-full bg-cream px-2 py-0.5 text-[11px] font-medium text-moss-900">
                {tag}
              </span>
            ))}
          </div>
        )}

        <div className="mt-auto flex items-end justify-between gap-2 pt-4">
          <div>
            <div className="flex items-baseline gap-2">
              <span className="text-lg font-bold text-moss-900">{formatRub(product.effective_price)}</span>
              {product.is_promo && product.promo_price !== null && product.promo_price < product.price && (
                <span className="text-xs font-medium text-ink/65 line-through">{formatRub(product.price)}</span>
              )}
            </div>
            <span
              className={`text-[11px] font-medium ${
                product.is_low_stock && product.in_stock ? 'text-blush-600' : 'text-ink/70'
              }`}
            >
              {product.in_stock ? `В наличии: ${product.stock_qty} шт.` : 'Ожидаем поставку'}
            </span>
          </div>

          <button
            type="button"
            disabled={!product.in_stock}
            onClick={handleAdd}
            className="btn-primary px-3.5 py-2 text-xs"
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            В корзину
          </button>
        </div>
      </div>
    </div>
  );
};
