import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Flower2, Gift, Minus, Plus, ShoppingBag, Sparkles } from 'lucide-react';
import { apiRequest, ApiError } from '../api/client';
import {
  formatRub,
  type BuilderComponents,
  type BuilderConfig,
  type BuilderPriceResult,
} from '../types/api';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';

export const BouquetBuilderPage: React.FC = () => {
  const { addCustomBouquet } = useCart();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [components, setComponents] = useState<BuilderComponents | null>(null);
  const [flowerQty, setFlowerQty] = useState<Record<number, number>>({});
  const [wrapId, setWrapId] = useState<number | null>(null);
  const [accQty, setAccQty] = useState<Record<number, number>>({});
  const [giftNote, setGiftNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    apiRequest<BuilderComponents>('/builder/components')
      .then((data) => {
        setComponents(data);
        if (data.flowers.length > 0) {
          setFlowerQty({ [data.flowers[0].id]: Math.min(5, data.flowers[0].stock_qty) });
        }
        if (data.wraps.length > 0) {
          setWrapId(data.wraps[0].id);
        }
      })
      .catch(() => showToast('Не удалось загрузить компоненты конструктора', 'error'));
  }, [showToast]);

  const selectedFlowers = Object.entries(flowerQty)
    .filter(([, q]) => q > 0)
    .map(([id, quantity]) => ({ product_id: Number(id), quantity }));

  const selectedAccessories = Object.entries(accQty)
    .filter(([, q]) => q > 0)
    .map(([id, quantity]) => ({ product_id: Number(id), quantity }));

  const liveTotal = (() => {
    if (!components) return 0;
    let sum = 0;
    for (const f of components.flowers) {
      sum += (flowerQty[f.id] ?? 0) * f.effective_price;
    }
    if (wrapId) {
      const w = components.wraps.find((x) => x.id === wrapId);
      if (w) sum += w.effective_price;
    }
    for (const a of components.accessories) {
      sum += (accQty[a.id] ?? 0) * a.effective_price;
    }
    return sum;
  })();

  const totalStems = selectedFlowers.reduce((acc, f) => acc + f.quantity, 0);

  const handleAddToCart = async () => {
    if (selectedFlowers.length === 0) {
      showToast('Выберите хотя бы один цветок для букета', 'error');
      return;
    }
    setSubmitting(true);
    const config: BuilderConfig = {
      flowers: selectedFlowers,
      wrap_product_id: wrapId,
      accessories: selectedAccessories,
      gift_note: giftNote.trim() || null,
    };
    try {
      const priced = await apiRequest<BuilderPriceResult>('/builder/price', {
        method: 'POST',
        body: config,
      });
      addCustomBouquet(config, priced);
      showToast('Авторский букет добавлен в корзину!');
      navigate('/cart');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Ошибка расчёта букета', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (!components) {
    return <div className="card h-96 animate-pulse bg-cream/60" />;
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-moss-700">Ателье</p>
        <h1 className="font-display text-4xl font-bold text-moss-900">Конструктор авторского букета</h1>
        <p className="mt-1 text-sm text-ink/70">
          Подберите состав цветов в пределах актуального наличия, упаковку, аксессуары и подпишите открытку.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Steps column */}
        <div className="space-y-6 lg:col-span-8">
          {/* Step 1: Flowers */}
          <section className="card p-5 sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-2xl font-bold text-moss-900">1. Выберите цветы</h2>
              <span className="badge bg-moss-50 text-moss-800">Выбрано стеблей: {totalStems}</span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {components.flowers.map((f) => {
                const qty = flowerQty[f.id] ?? 0;
                return (
                  <div
                    key={f.id}
                    className={`flex items-center gap-3 rounded-2xl border p-3 transition ${
                      qty > 0 ? 'border-moss-700 bg-moss-50/50' : 'border-moss-900/10 bg-white'
                    }`}
                  >
                    <img src={f.image_url} alt={f.title} width={64} height={64} decoding="async" className="h-16 w-16 rounded-xl object-cover" />
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-sm font-semibold leading-snug text-moss-900">{f.title}</p>
                      <p className="text-xs font-bold text-moss-700">{formatRub(f.effective_price)} / шт.</p>
                      <p className="text-[11px] text-ink/50">В наличии: {f.stock_qty} шт.</p>
                    </div>
                    <div className="flex items-center gap-1 rounded-full border border-moss-900/15 bg-white p-0.5">
                      <button
                        type="button"
                        onClick={() => setFlowerQty((prev) => ({ ...prev, [f.id]: Math.max(0, qty - 1) }))}
                        className="rounded-full p-1.5 hover:bg-cream"
                        aria-label="Уменьшить"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-6 text-center text-xs font-bold">{qty}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setFlowerQty((prev) => ({ ...prev, [f.id]: Math.min(f.stock_qty, qty + 1) }))
                        }
                        className="rounded-full p-1.5 hover:bg-cream"
                        aria-label="Увеличить"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Step 2: Wrap */}
          <section className="card p-5 sm:p-6">
            <h2 className="font-display mb-4 text-2xl font-bold text-moss-900">2. Обёртка и лента</h2>
            <div className="grid gap-3 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => setWrapId(null)}
                className={`flex flex-col items-start rounded-2xl border p-4 text-left transition ${
                  wrapId === null ? 'border-moss-700 bg-moss-50/60' : 'border-moss-900/10 hover:bg-cream/50'
                }`}
              >
                <span className="text-sm font-semibold text-moss-900">Без упаковки</span>
                <span className="mt-1 text-xs text-ink/60">Только лента — 0 ₽</span>
              </button>
              {components.wraps.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => setWrapId(w.id)}
                  className={`flex items-center gap-3 rounded-2xl border p-3 text-left transition ${
                    wrapId === w.id ? 'border-moss-700 bg-moss-50/60' : 'border-moss-900/10 hover:bg-cream/50'
                  }`}
                >
                  <img src={w.image_url} alt={w.title} width={48} height={48} decoding="async" className="h-12 w-12 rounded-xl object-cover" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold leading-snug text-moss-900">{w.title}</p>
                    <p className="mt-0.5 text-xs font-bold text-moss-700">+{formatRub(w.effective_price)}</p>
                  </div>
                  {wrapId === w.id && <Check className="h-4 w-4 shrink-0 text-moss-700" />}
                </button>
              ))}
            </div>
          </section>

          {/* Step 3: Accessories & Gift Note */}
          <section className="card space-y-4 p-5 sm:p-6">
            <h2 className="font-display text-2xl font-bold text-moss-900">3. Аксессуары и записка</h2>
            <div className="grid gap-3 sm:grid-cols-3">
              {components.accessories.map((a) => {
                const qty = accQty[a.id] ?? 0;
                return (
                  <div
                    key={a.id}
                    className={`flex flex-col justify-between rounded-2xl border p-3 transition ${
                      qty > 0 ? 'border-moss-700 bg-moss-50/50' : 'border-moss-900/10'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <img src={a.image_url} alt={a.title} width={48} height={48} decoding="async" className="h-12 w-12 rounded-xl object-cover" />
                      <div>
                        <p className="text-xs font-semibold leading-snug text-moss-900">{a.title}</p>
                        <p className="text-xs font-bold text-moss-700">{formatRub(a.effective_price)}</p>
                      </div>
                    </div>
                    <div className="mt-3 flex items-center justify-between">
                      <span className="text-[11px] text-ink/50">До {a.stock_qty} шт.</span>
                      <div className="flex items-center gap-1 rounded-full border border-moss-900/15 bg-white p-0.5">
                        <button
                          type="button"
                          onClick={() => setAccQty((p) => ({ ...p, [a.id]: Math.max(0, qty - 1) }))}
                          className="rounded-full p-1 hover:bg-cream"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="w-5 text-center text-xs font-bold">{qty}</span>
                        <button
                          type="button"
                          onClick={() => setAccQty((p) => ({ ...p, [a.id]: Math.min(a.stock_qty, qty + 1) }))}
                          className="rounded-full p-1 hover:bg-cream"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div>
              <div className="flex justify-between">
                <label className="text-xs font-semibold text-ink/75">Текст записки для получателя (опционально)</label>
                <span className="text-[11px] text-ink/50">{giftNote.length}/300</span>
              </div>
              <textarea
                rows={3}
                maxLength={300}
                value={giftNote}
                onChange={(e) => setGiftNote(e.target.value)}
                placeholder="Например: «С днём рождения! Пусть каждый день цветёт»"
                className="input-field mt-1.5"
              />
            </div>
          </section>
        </div>

        {/* Sticky Live Summary */}
        <aside className="lg:col-span-4">
          <div className="card sticky top-24 space-y-5 p-6">
            <div className="flex items-center gap-2 text-moss-800">
              <Sparkles className="h-5 w-5 text-chamomile-600" />
              <h2 className="font-display text-2xl font-bold">Ваш букет</h2>
            </div>

            {selectedFlowers.length === 0 ? (
              <div className="rounded-2xl bg-linen p-6 text-center text-xs text-ink/60">
                <Flower2 className="mx-auto mb-2 h-8 w-8 text-moss-700/40" />
                Добавьте цветы слева, чтобы собрать композицию
              </div>
            ) : (
              <ul className="space-y-2 text-sm">
                {selectedFlowers.map(({ product_id, quantity }) => {
                  const f = components.flowers.find((x) => x.id === product_id);
                  if (!f) return null;
                  return (
                    <li key={product_id} className="flex justify-between gap-2">
                      <span className="text-ink/80">
                        {f.title} × {quantity}
                      </span>
                      <span className="font-semibold">{formatRub(f.effective_price * quantity)}</span>
                    </li>
                  );
                })}
                {wrapId && (
                  <li className="flex justify-between gap-2 border-t border-moss-900/10 pt-2">
                    <span className="text-ink/80">
                      {components.wraps.find((w) => w.id === wrapId)?.title}
                    </span>
                    <span className="font-semibold">
                      {formatRub(components.wraps.find((w) => w.id === wrapId)?.effective_price ?? 0)}
                    </span>
                  </li>
                )}
                {selectedAccessories.map(({ product_id, quantity }) => {
                  const a = components.accessories.find((x) => x.id === product_id);
                  if (!a) return null;
                  return (
                    <li key={product_id} className="flex justify-between gap-2">
                      <span className="text-ink/80">
                        {a.title} × {quantity}
                      </span>
                      <span className="font-semibold">{formatRub(a.effective_price * quantity)}</span>
                    </li>
                  );
                })}
              </ul>
            )}

            {giftNote.trim() && (
              <div className="rounded-xl bg-chamomile-100/70 p-3 text-xs text-moss-900">
                <span className="inline-flex items-center gap-1 font-semibold">
                  <Gift className="h-3.5 w-3.5" /> Записка:
                </span>
                <p className="mt-1 italic">«{giftNote.trim()}»</p>
              </div>
            )}

            <div className="border-t border-moss-900/10 pt-4">
              <div className="flex items-baseline justify-between">
                <span className="text-sm font-semibold text-ink/70">Итоговая стоимость</span>
                <span className="text-2xl font-bold text-moss-900">{formatRub(liveTotal)}</span>
              </div>
              <p className="mt-1 text-[11px] text-ink/55">
                {liveTotal >= 5000 ? 'Доставка будет бесплатной!' : 'Бесплатная доставка при заказе от 5 000 ₽'}
              </p>
            </div>

            <button
              type="button"
              disabled={selectedFlowers.length === 0 || submitting}
              onClick={handleAddToCart}
              className="btn-primary w-full py-3"
            >
              <ShoppingBag className="h-4 w-4" />
              {submitting ? 'Проверяем наличие...' : 'Добавить букет в корзину'}
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
};
