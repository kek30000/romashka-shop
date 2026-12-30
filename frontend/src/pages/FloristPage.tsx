import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Boxes, ClipboardList, Edit3, Plus, RotateCcw, Store, Trash2 } from 'lucide-react';
import { apiRequest, ApiError } from '../api/client';
import {
  formatDateTime,
  formatRub,
  ORDER_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  PRODUCT_TYPE_LABELS,
  type Order,
  type Product,
  type ProductType,
  type RestockRequest,
} from '../types/api';
import { useToast } from '../context/ToastContext';

const PRESET_IMAGES = [
  { label: 'Ромашки (монобукет)', url: '/images/bouquet-chamomile.jpg' },
  { label: 'Пионовидная коробка', url: '/images/bouquet-peony-box.jpg' },
  { label: 'Летняя корзина', url: '/images/bouquet-basket.jpg' },
  { label: 'Пастельные тюльпаны', url: '/images/bouquet-tulips.jpg' },
  { label: 'Лаванда и роза', url: '/images/bouquet-lavender-box.jpg' },
  { label: 'Белые пионы', url: '/images/bouquet-peonies-out.jpg' },
];

export const FloristPage: React.FC = () => {
  const { showToast } = useToast();
  const [tab, setTab] = useState<'orders' | 'catalog' | 'stock'>('orders');

  const [orders, setOrders] = useState<Order[]>([]);
  const [orderStatusFilter, setOrderStatusFilter] = useState('');
  const [products, setProducts] = useState<Product[]>([]);
  const [stock, setStock] = useState<Product[]>([]);
  const [restocks, setRestocks] = useState<RestockRequest[]>([]);

  // Product editor state
  const [editingId, setEditingId] = useState<number | null>(null);
  const [pTitle, setPTitle] = useState('');
  const [pDesc, setPDesc] = useState('');
  const [pType, setPType] = useState<ProductType>('mono');
  const [pFlowers, setPFlowers] = useState('Ромашки, Эвкалипт');
  const [pImg, setPImg] = useState('/images/bouquet-chamomile.jpg');
  const [pPrice, setPPrice] = useState('2900');
  const [pPromoPrice, setPPromoPrice] = useState('');
  const [pIsPromo, setPIsPromo] = useState(false);
  const [pStock, setPStock] = useState('5');
  const [showForm, setShowForm] = useState(false);

  // Restock form
  const [restockProductId, setRestockProductId] = useState<number | null>(null);
  const [restockQty, setRestockQty] = useState('10');
  const [restockCost, setRestockCost] = useState('5000');
  const [restockComment, setRestockComment] = useState('');

  const loadAll = useCallback(async () => {
    try {
      const [ord, prods, st, reqs] = await Promise.all([
        apiRequest<Order[]>('/florist/orders', { params: { status: orderStatusFilter || undefined } }),
        apiRequest<Product[]>('/florist/products'),
        apiRequest<Product[]>('/florist/stock'),
        apiRequest<RestockRequest[]>('/florist/restock-requests'),
      ]);
      setOrders(ord);
      setProducts(prods);
      setStock(st);
      setRestocks(reqs);
    } catch {
      showToast('Не удалось загрузить рабочее место флориста', 'error');
    }
  }, [orderStatusFilter, showToast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const changeOrderStatus = async (order: Order, nextStatus: 'in_progress' | 'ready' | 'completed' | 'cancelled') => {
    let comment: string | undefined;
    if (nextStatus === 'cancelled') {
      const input = window.prompt('Укажите причину отмены заказа (обязательно):');
      if (!input || input.trim().length < 3) {
        showToast('Укажите причину отмены (от 3 символов)', 'error');
        return;
      }
      comment = input.trim();
    }
    try {
      await apiRequest(`/florist/orders/${order.id}/status`, {
        method: 'POST',
        body: { status: nextStatus, comment },
      });
      showToast(`Заказ ${order.order_number} → ${ORDER_STATUS_LABELS[nextStatus]}`);
      void loadAll();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Не удалось изменить статус', 'error');
    }
  };

  const openNewProduct = () => {
    setEditingId(null);
    setPTitle('');
    setPDesc('');
    setPType('mono');
    setPFlowers('');
    setPImg('/images/bouquet-chamomile.jpg');
    setPPrice('2900');
    setPPromoPrice('');
    setPIsPromo(false);
    setPStock('5');
    setShowForm(true);
  };

  const openEditProduct = (p: Product) => {
    setEditingId(p.id);
    setPTitle(p.title);
    setPDesc(p.description);
    setPType(p.product_type);
    setPFlowers(p.flower_composition.join(', '));
    setPImg(p.image_url);
    setPPrice(String(p.price));
    setPPromoPrice(p.promo_price !== null ? String(p.promo_price) : '');
    setPIsPromo(p.is_promo);
    setPStock(String(p.stock_qty));
    setShowForm(true);
  };

  const saveProduct = async (targetStatus: 'published' | 'draft') => {
    if (!window.confirm('Вы действительно хотите сохранить изменения?')) return;
    const body = {
      title: pTitle,
      description: pDesc,
      product_type: pType,
      flower_composition: pFlowers.split(',').map((s) => s.trim()).filter(Boolean),
      image_url: pImg,
      price: pPrice,
      promo_price: pIsPromo && pPromoPrice ? pPromoPrice : null,
      is_promo: pIsPromo,
      is_builder_component: ['single', 'wrap', 'accessory'].includes(pType),
      stock_qty: Number(pStock),
      status: targetStatus,
    };
    try {
      if (editingId) {
        await apiRequest(`/florist/products/${editingId}`, { method: 'PATCH', body });
        showToast('Изменения успешно сохранены');
      } else {
        await apiRequest('/florist/products', { method: 'POST', body });
        showToast(targetStatus === 'draft' ? 'Объявление сохранено в черновик' : 'Объявление опубликовано');
      }
      setShowForm(false);
      void loadAll();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Ошибка сохранения объявления', 'error');
    }
  };

  const deleteProduct = async (p: Product) => {
    if (!window.confirm(`Вы уверены, что хотите удалить объявление «${p.title}»?`)) return;
    try {
      await apiRequest(`/florist/products/${p.id}`, { method: 'DELETE' });
      void loadAll();
      showToast(`Объявление «${p.title}» удалено`, 'info', {
        label: 'Отменить действие',
        onClick: async () => {
          await apiRequest(`/florist/products/${p.id}/restore`, { method: 'POST' });
          showToast('Объявление восстановлено');
          void loadAll();
        },
      });
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Ошибка удаления', 'error');
    }
  };

  const submitRestock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restockProductId) return;
    try {
      const res = await apiRequest<RestockRequest>('/florist/restock-requests', {
        method: 'POST',
        body: {
          product_id: restockProductId,
          quantity: Number(restockQty),
          total_cost: restockCost,
          comment: restockComment.trim() || null,
        },
      });
      showToast(
        res.status === 'approved'
          ? 'Пополнение применено (накладная сформирована)'
          : 'Заявка отправлена на согласование управляющему',
      );
      setRestockProductId(null);
      setRestockComment('');
      void loadAll();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Ошибка создания заявки', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-moss-700">Приватный доступ • Флорист</p>
        <h1 className="font-display text-4xl font-bold text-moss-900">Рабочее место флориста</h1>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-moss-900/10 pb-3">
        {[
          { id: 'orders', label: `Очередь заказов (${orders.length})`, icon: ClipboardList },
          { id: 'catalog', label: `Каталог (${products.length})`, icon: Store },
          {
            id: 'stock',
            label: `Остатки и заявки (дефицит: ${stock.filter((s) => s.is_low_stock).length})`,
            icon: Boxes,
          },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold ${
                tab === t.id ? 'bg-moss-700 text-white' : 'bg-white text-ink/75 hover:bg-moss-50'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* ORDERS QUEUE */}
      {tab === 'orders' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-ink/60">Сортировка по приоритету: от старых заказов к новым (F03-03).</p>
            <select
              value={orderStatusFilter}
              onChange={(e) => setOrderStatusFilter(e.target.value)}
              className="input-field max-w-[200px]"
            >
              <option value="">Все статусы</option>
              {Object.entries(ORDER_STATUS_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-3">
            {orders.map((o) => (
              <div key={o.id} className="card space-y-3 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono text-sm font-bold text-moss-900">{o.order_number}</span>
                    <span className="ml-2 text-xs text-ink/60">
                      {o.customer_name} • {o.customer_phone}
                    </span>
                  </div>
                  <div className="flex gap-1.5">
                    <span className="badge bg-moss-50 text-moss-900">{ORDER_STATUS_LABELS[o.status]}</span>
                    <span className="badge bg-chamomile-100 text-moss-900">
                      {PAYMENT_STATUS_LABELS[o.payment_status]} ({formatRub(o.paid_amount)} / {formatRub(o.total_amount)})
                    </span>
                  </div>
                </div>

                <div className="rounded-xl bg-linen p-3 text-xs">
                  {o.items.map((it) => (
                    <div key={it.id} className="py-1">
                      <strong>
                        {it.title_snapshot} × {it.quantity}
                      </strong>
                      {it.custom_config?.lines && (
                        <p className="text-ink/65">
                          Состав: {it.custom_config.lines.map((l) => `${l.title} ×${l.quantity}`).join(', ')}
                        </p>
                      )}
                      {it.custom_config?.gift_note && (
                        <p className="italic text-moss-700">Записка: «{it.custom_config.gift_note}»</p>
                      )}
                    </div>
                  ))}
                  {o.comment && <p className="mt-1 text-blush-600">Комментарий клиента: {o.comment}</p>}
                  <p className="mt-1 text-ink/60">
                    {o.delivery_type === 'pickup' ? 'Самовывоз' : `Доставка: ${o.delivery_address}`} • Готовность:{' '}
                    {formatDateTime(o.desired_at)}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {o.status === 'new' && (
                    <button
                      type="button"
                      onClick={() => changeOrderStatus(o, 'in_progress')}
                      className="btn-primary text-xs"
                    >
                      Взять в работу
                    </button>
                  )}
                  {o.status === 'in_progress' && (
                    <button
                      type="button"
                      onClick={() => changeOrderStatus(o, 'ready')}
                      className="btn-primary text-xs"
                    >
                      Заказ собран
                    </button>
                  )}
                  {o.status === 'ready' && (
                    <button
                      type="button"
                      onClick={() => changeOrderStatus(o, 'completed')}
                      className="btn-primary text-xs"
                    >
                      Выдан / Завершён
                    </button>
                  )}
                  {(o.status === 'new' || o.status === 'in_progress' || o.status === 'ready') && (
                    <button
                      type="button"
                      onClick={() => changeOrderStatus(o, 'cancelled')}
                      className="btn-danger text-xs"
                    >
                      Отменить заказ
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* CATALOG CRUD */}
      {tab === 'catalog' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button type="button" onClick={openNewProduct} className="btn-primary text-xs">
              <Plus className="h-4 w-4" /> Добавить объявление
            </button>
          </div>

          {showForm && (
            <div className="card space-y-4 border-moss-700/30 p-5">
              <h2 className="font-display text-2xl font-bold text-moss-900">
                {editingId ? 'Редактирование объявления' : 'Новое объявление'}
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  value={pTitle}
                  onChange={(e) => setPTitle(e.target.value)}
                  placeholder="Название *"
                  className="input-field"
                />
                <select value={pType} onChange={(e) => setPType(e.target.value as ProductType)} className="input-field">
                  {(Object.keys(PRODUCT_TYPE_LABELS) as ProductType[]).map((k) => (
                    <option key={k} value={k}>
                      {PRODUCT_TYPE_LABELS[k]}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={0}
                  value={pPrice}
                  onChange={(e) => setPPrice(e.target.value)}
                  placeholder="Цена ₽"
                  className="input-field"
                />
                <input
                  type="number"
                  min={0}
                  value={pStock}
                  onChange={(e) => setPStock(e.target.value)}
                  placeholder="Остаток шт."
                  className="input-field"
                />
                <input
                  value={pFlowers}
                  onChange={(e) => setPFlowers(e.target.value)}
                  placeholder="Цветы в составе через запятую"
                  className="input-field"
                />
                <select value={pImg} onChange={(e) => setPImg(e.target.value)} className="input-field">
                  {PRESET_IMAGES.map((im) => (
                    <option key={im.url} value={im.url}>
                      Фото: {im.label}
                    </option>
                  ))}
                </select>
              </div>
              <textarea
                rows={2}
                value={pDesc}
                onChange={(e) => setPDesc(e.target.value)}
                placeholder="Подробное описание *"
                className="input-field"
              />
              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-2 text-xs font-semibold">
                  <input
                    type="checkbox"
                    checked={pIsPromo}
                    onChange={(e) => setPIsPromo(e.target.checked)}
                    className="h-4 w-4 accent-moss-700"
                  />
                  Акционный товар
                </label>
                {pIsPromo && (
                  <input
                    type="number"
                    min={0}
                    value={pPromoPrice}
                    onChange={(e) => setPPromoPrice(e.target.value)}
                    placeholder="Акционная цена ₽"
                    className="input-field max-w-[180px]"
                  />
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => saveProduct('published')} className="btn-primary text-xs">
                  Опубликовать
                </button>
                <button type="button" onClick={() => saveProduct('draft')} className="btn-secondary text-xs">
                  Сохранить в черновик
                </button>
                <button type="button" onClick={() => setShowForm(false)} className="btn-secondary text-xs">
                  Закрыть
                </button>
              </div>
            </div>
          )}

          <div className="grid gap-3 md:grid-cols-2">
            {products.map((p) => (
              <div key={p.id} className="card flex items-center gap-3 p-4">
                <img src={p.image_url} alt={p.title} width={64} height={64} decoding="async" className="h-16 w-16 rounded-xl object-cover" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-sm font-bold text-moss-900">{p.title}</p>
                    <span className="badge bg-cream text-[10px]">{p.status}</span>
                  </div>
                  <p className="text-xs text-ink/65">
                    {formatRub(p.effective_price)} • Остаток: <strong>{p.stock_qty} шт.</strong>
                  </p>
                </div>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => openEditProduct(p)}
                    className="rounded-lg p-2 text-moss-700 hover:bg-moss-50"
                    title="Редактировать"
                  >
                    <Edit3 className="h-4 w-4" />
                  </button>
                  {p.status === 'deleted' ? (
                    <button
                      type="button"
                      onClick={async () => {
                        await apiRequest(`/florist/products/${p.id}/restore`, { method: 'POST' });
                        showToast('Объявление восстановлено');
                        void loadAll();
                      }}
                      className="rounded-lg p-2 text-moss-700 hover:bg-moss-50"
                      title="Восстановить"
                    >
                      <RotateCcw className="h-4 w-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => deleteProduct(p)}
                      className="rounded-lg p-2 text-blush-500 hover:bg-blush-50"
                      title="Удалить"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* STOCK & RESTOCK REQUESTS */}
      {tab === 'stock' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-7">
            <h2 className="font-display text-2xl font-bold text-moss-900">
              Остатки (от меньшего к большему, порог ≤ 3 шт.)
            </h2>
            {stock.map((s) => (
              <div
                key={s.id}
                className={`card flex items-center justify-between gap-3 p-4 ${
                  s.is_low_stock ? 'border-blush-500/40 bg-blush-50/40' : ''
                }`}
              >
                <div>
                  <div className="flex items-center gap-2">
                    {s.is_low_stock && <AlertTriangle className="h-4 w-4 text-blush-600" />}
                    <p className="text-sm font-bold text-moss-900">{s.title}</p>
                  </div>
                  <p className="text-xs text-ink/60">
                    Остаток: <strong className={s.is_low_stock ? 'text-blush-600' : ''}>{s.stock_qty} шт.</strong>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setRestockProductId(s.id)}
                  className="btn-secondary text-xs"
                >
                  Заявка на пополнение
                </button>
              </div>
            ))}
          </div>

          <div className="space-y-4 lg:col-span-5">
            {restockProductId && (
              <form onSubmit={submitRestock} className="card space-y-3 border-moss-700/30 p-5">
                <h3 className="font-display text-xl font-bold text-moss-900">
                  Пополнение: {stock.find((x) => x.id === restockProductId)?.title}
                </h3>
                <input
                  type="number"
                  min={1}
                  required
                  value={restockQty}
                  onChange={(e) => setRestockQty(e.target.value)}
                  placeholder="Количество (шт.)"
                  className="input-field"
                />
                <input
                  type="number"
                  min={0}
                  required
                  value={restockCost}
                  onChange={(e) => setRestockCost(e.target.value)}
                  placeholder="Закупочная сумма (₽)"
                  className="input-field"
                />
                <input
                  value={restockComment}
                  onChange={(e) => setRestockComment(e.target.value)}
                  placeholder="Комментарий (опционально)"
                  className="input-field"
                />
                <div className="flex gap-2">
                  <button type="submit" className="btn-primary text-xs">
                    Отправить на согласование
                  </button>
                  <button
                    type="button"
                    onClick={() => setRestockProductId(null)}
                    className="btn-secondary text-xs"
                  >
                    Отмена
                  </button>
                </div>
              </form>
            )}

            <div className="card space-y-3 p-5">
              <h3 className="font-display text-xl font-bold text-moss-900">Мои заявки на пополнение</h3>
              {restocks.length === 0 ? (
                <p className="text-xs text-ink/60">Заявок пока нет.</p>
              ) : (
                restocks.map((r) => (
                  <div key={r.id} className="rounded-xl bg-linen p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <strong>{r.product_title}</strong>
                      <span className="badge bg-white">{r.status}</span>
                    </div>
                    <p className="mt-1 text-ink/70">
                      +{r.quantity} шт. • {formatRub(r.total_cost)}
                      {r.invoice_number && ` • Накладная ${r.invoice_number}`}
                    </p>
                    {r.decision_comment && <p className="mt-1 text-moss-800">Комментарий: {r.decision_comment}</p>}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
