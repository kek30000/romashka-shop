import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, Heart, MessageSquareWarning, Package, Star, Trash2, User as UserIcon } from 'lucide-react';
import { apiRequest, ApiError } from '../api/client';
import {
  formatDateTime,
  formatRub,
  ORDER_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  type Complaint,
  type NotificationList,
  type NotificationPref,
  type Order,
  type Product,
} from '../types/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ProductCard } from '../components/ProductCard';

const NOTIF_LABELS: Record<string, string> = {
  order_status: 'Изменения статуса заказа',
  new_order: 'Новые заказы (для сотрудников)',
  low_stock: 'Оповещения о малом остатке (≤ 3 шт.)',
  restock_request: 'Заявки на пополнение',
  complaint_update: 'Ответы по обращениям и жалобам',
  review_reminder: 'Напоминания об отзывах',
  promo_news: 'Акции и новости магазина',
};

export const AccountPage: React.FC = () => {
  const { user, refreshUser, refreshNotifications, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [tab, setTab] = useState<'orders' | 'favorites' | 'profile' | 'notifications' | 'complaints'>('orders');
  const [orders, setOrders] = useState<Order[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [orderSearch, setOrderSearch] = useState('');
  const [favorites, setFavorites] = useState<Product[]>([]);
  const [notifs, setNotifs] = useState<NotificationList>({ unread_count: 0, items: [] });
  const [prefs, setPrefs] = useState<NotificationPref[]>([]);
  const [complaints, setComplaints] = useState<Complaint[]>([]);

  // Profile form
  const [firstName, setFirstName] = useState(user?.first_name ?? '');
  const [lastName, setLastName] = useState(user?.last_name ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');

  // Review draft
  const [reviewOrderId, setReviewOrderId] = useState<number | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewText, setReviewText] = useState('');

  // Complaint form
  const [compTarget, setCompTarget] = useState<'product' | 'staff'>('product');
  const [compReason, setCompReason] = useState('');
  const [compDesc, setCompDesc] = useState('');

  const loadData = useCallback(async () => {
    try {
      const [ord, fav, nf, pr, cp] = await Promise.all([
        apiRequest<Order[]>('/account/orders', {
          params: { status: statusFilter || undefined, q: orderSearch.trim() || undefined },
        }),
        apiRequest<Product[]>('/account/favorites'),
        apiRequest<NotificationList>('/notifications'),
        apiRequest<NotificationPref[]>('/notifications/preferences'),
        apiRequest<Complaint[]>('/account/complaints'),
      ]);
      setOrders(ord);
      setFavorites(fav);
      setNotifs(nf);
      setPrefs(pr);
      setComplaints(cp);
    } catch {
      showToast('Не удалось загрузить данные кабинета', 'error');
    }
  }, [statusFilter, orderSearch, showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (user) {
      setFirstName(user.first_name);
      setLastName(user.last_name ?? '');
      setPhone(user.phone ?? '');
      setEmail(user.email);
    }
  }, [user]);

  const handleCancelOrder = async (order: Order) => {
    const warn =
      order.status === 'in_progress'
        ? 'Заказ уже в сборке — при отмене предоплата не возвращается. Продолжить?'
        : 'Отменить заказ? Оплаченная сумма будет возвращена полностью.';
    if (!window.confirm(warn)) return;
    try {
      await apiRequest(`/orders/${order.id}/cancel`, {
        method: 'POST',
        body: { reason: 'Отменено покупателем в ЛК' },
      });
      showToast(`Заказ ${order.order_number} отменён`);
      void loadData();
      void refreshNotifications();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Не удалось отменить заказ', 'error');
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewOrderId) return;
    try {
      await apiRequest('/reviews', {
        method: 'POST',
        body: { order_id: reviewOrderId, rating: reviewRating, text: reviewText },
      });
      showToast('Спасибо за отзыв!');
      setReviewOrderId(null);
      setReviewText('');
      void loadData();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Ошибка отправки отзыва', 'error');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/account/profile', {
        method: 'PATCH',
        body: { first_name: firstName, last_name: lastName, phone, email },
      });
      await refreshUser();
      showToast('Изменения успешно сохранены');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Ошибка сохранения профиля', 'error');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/account/change-password', {
        method: 'POST',
        body: { current_password: curPw, new_password: newPw },
      });
      setCurPw('');
      setNewPw('');
      showToast('Пароль успешно изменён');
      void refreshNotifications();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Ошибка смены пароля', 'error');
    }
  };

  const handleDeleteAccount = async () => {
    if (!window.confirm('Вы действительно хотите удалить учетную запись?')) return;
    try {
      await apiRequest('/account/profile', { method: 'DELETE' });
      logout();
      showToast('Учетная запись удалена', 'info');
      navigate('/');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Не удалось удалить аккаунт', 'error');
    }
  };

  const handleTogglePref = async (notification_type: string, enabled: boolean) => {
    try {
      const updated = await apiRequest<NotificationPref[]>('/notifications/preferences', {
        method: 'PATCH',
        body: { preferences: [{ notification_type, enabled }] },
      });
      setPrefs(updated);
      showToast('Настройки уведомлений сохранены');
    } catch {
      showToast('Ошибка сохранения настроек', 'error');
    }
  };

  const handleCreateComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/account/complaints', {
        method: 'POST',
        body: { target_type: compTarget, reason: compReason, description: compDesc },
      });
      setCompReason('');
      setCompDesc('');
      showToast('Обращение отправлено руководству магазина');
      void loadData();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Ошибка отправки обращения', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-moss-700">
            Профиль {user?.profile_number}
          </p>
          <h1 className="font-display text-4xl font-bold text-moss-900">Личный кабинет</h1>
        </div>
        <div className="flex gap-2">
          {(user?.role === 'florist' || user?.role === 'manager') && (
            <Link to="/florist" className="btn-secondary text-xs">
              Кабинет Флориста
            </Link>
          )}
          {user?.role === 'manager' && (
            <Link to="/manager" className="btn-primary text-xs">
              Кабинет Управляющего
            </Link>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-moss-900/10 pb-3">
        {[
          { id: 'orders', label: `Заказы (${orders.length})`, icon: Package },
          { id: 'favorites', label: `Избранное (${favorites.length})`, icon: Heart },
          { id: 'profile', label: 'Профиль', icon: UserIcon },
          { id: 'notifications', label: `Уведомления (${notifs.unread_count})`, icon: Bell },
          { id: 'complaints', label: `Обращения (${complaints.length})`, icon: MessageSquareWarning },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition ${
                tab === t.id ? 'bg-moss-700 text-white' : 'bg-white text-ink/75 hover:bg-moss-50'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* ORDERS TAB */}
      {tab === 'orders' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-3">
            <input
              value={orderSearch}
              onChange={(e) => setOrderSearch(e.target.value)}
              placeholder="Поиск по номеру или букету..."
              className="input-field max-w-xs"
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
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

          {orders.length === 0 ? (
            <div className="card py-12 text-center text-sm text-ink/60">Заказов пока нет.</div>
          ) : (
            <div className="space-y-4">
              {orders.map((o) => (
                <div key={o.id} className="card space-y-3 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-mono text-sm font-bold text-moss-900">{o.order_number}</span>
                      <span className="ml-2 text-xs text-ink/55">{formatDateTime(o.created_at)}</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <span className="badge bg-moss-50 text-moss-800">{ORDER_STATUS_LABELS[o.status]}</span>
                      <span className="badge bg-chamomile-100 text-moss-900">
                        {PAYMENT_STATUS_LABELS[o.payment_status]}
                      </span>
                    </div>
                  </div>

                  <ul className="space-y-1 text-sm text-ink/80">
                    {o.items.map((it) => (
                      <li key={it.id} className="flex justify-between">
                        <span>
                          {it.title_snapshot} × {it.quantity}
                        </span>
                        <span className="font-semibold">{formatRub(it.line_total)}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-moss-900/10 pt-3 text-xs">
                    <div className="space-y-0.5 text-ink/70">
                      <p>
                        Итого: <strong>{formatRub(o.total_amount)}</strong> • Оплачено:{' '}
                        <strong>{formatRub(o.paid_amount)}</strong>
                        {o.refund_amount > 0 && ` • Возврат: ${formatRub(o.refund_amount)}`}
                        {o.retained_amount > 0 && ` • Удержано: ${formatRub(o.retained_amount)}`}
                      </p>
                      <p>
                        {o.delivery_type === 'pickup' ? 'Самовывоз' : `Доставка: ${o.delivery_address}`} • К{' '}
                        {formatDateTime(o.desired_at)}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {(o.status === 'new' || o.status === 'in_progress') && (
                        <button type="button" onClick={() => handleCancelOrder(o)} className="btn-danger text-xs">
                          Отменить заказ
                        </button>
                      )}
                      {o.status === 'completed' && !o.has_review && (
                        <button
                          type="button"
                          onClick={() => setReviewOrderId(o.id)}
                          className="btn-secondary text-xs"
                        >
                          <Star className="h-3.5 w-3.5" /> Оставить отзыв
                        </button>
                      )}
                    </div>
                  </div>

                  {reviewOrderId === o.id && (
                    <form onSubmit={handleSubmitReview} className="space-y-3 rounded-xl bg-linen p-4">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold">Оценка:</span>
                        {[1, 2, 3, 4, 5].map((s) => (
                          <button
                            key={s}
                            type="button"
                            onClick={() => setReviewRating(s)}
                            className="p-0.5"
                          >
                            <Star
                              className={`h-5 w-5 ${
                                s <= reviewRating ? 'fill-chamomile-500 text-chamomile-600' : 'text-ink/25'
                              }`}
                            />
                          </button>
                        ))}
                      </div>
                      <textarea
                        required
                        minLength={3}
                        rows={2}
                        value={reviewText}
                        onChange={(e) => setReviewText(e.target.value)}
                        placeholder="Расскажите о свежести букета и сервисе..."
                        className="input-field"
                      />
                      <div className="flex gap-2">
                        <button type="submit" className="btn-primary text-xs">
                          Опубликовать отзыв
                        </button>
                        <button
                          type="button"
                          onClick={() => setReviewOrderId(null)}
                          className="btn-secondary text-xs"
                        >
                          Отмена
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* FAVORITES TAB */}
      {tab === 'favorites' && (
        <div>
          {favorites.length === 0 ? (
            <div className="card py-12 text-center text-sm text-ink/60">
              Список избранного пуст. Нажмите на сердце в каталоге, чтобы сохранить букет.
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {favorites.map((p) => (
                <ProductCard
                  key={p.id}
                  product={p}
                  onToggleFavorite={async (prod) => {
                    await apiRequest(`/account/favorites/${prod.id}`, { method: 'DELETE' });
                    setFavorites((prev) => prev.filter((x) => x.id !== prod.id));
                  }}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* PROFILE TAB */}
      {tab === 'profile' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <form onSubmit={handleSaveProfile} className="card space-y-4 p-6">
            <h2 className="font-display text-2xl font-bold text-moss-900">Личные данные</h2>
            <p className="text-xs text-ink/55">
              Зарегистрирован: {user ? formatDateTime(user.created_at) : '—'} • Роль: {user?.role}
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold">Имя *</label>
                <input required value={firstName} onChange={(e) => setFirstName(e.target.value)} className="input-field" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Фамилия</label>
                <input value={lastName} onChange={(e) => setLastName(e.target.value)} className="input-field" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Телефон</label>
                <input value={phone} onChange={(e) => setPhone(e.target.value)} className="input-field" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Email *</label>
                <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="input-field" />
              </div>
            </div>
            <button type="submit" className="btn-primary">
              Сохранить изменения
            </button>
          </form>

          <div className="space-y-6">
            <form onSubmit={handleChangePassword} className="card space-y-3 p-6">
              <h2 className="font-display text-2xl font-bold text-moss-900">Смена пароля</h2>
              <input
                type="password"
                required
                value={curPw}
                onChange={(e) => setCurPw(e.target.value)}
                placeholder="Текущий пароль"
                className="input-field"
              />
              <input
                type="password"
                required
                minLength={6}
                value={newPw}
                onChange={(e) => setNewPw(e.target.value)}
                placeholder="Новый пароль (от 6 символов)"
                className="input-field"
              />
              <button type="submit" className="btn-secondary">
                Обновить пароль
              </button>
            </form>

            {user?.role === 'customer' && (
              <div className="card border-blush-500/25 bg-blush-50/40 p-6">
                <h3 className="font-display text-xl font-bold text-blush-600">Удаление аккаунта</h3>
                <p className="mt-1 text-xs text-ink/70">
                  Удаление доступно при отсутствии активных заказов. Персональные данные будут обезличены.
                </p>
                <button type="button" onClick={handleDeleteAccount} className="btn-danger mt-4 text-xs">
                  <Trash2 className="h-3.5 w-3.5" /> Удалить аккаунт
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* NOTIFICATIONS TAB */}
      {tab === 'notifications' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-8">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-bold text-moss-900">История уведомлений</h2>
              {notifs.unread_count > 0 && (
                <button
                  type="button"
                  onClick={async () => {
                    await apiRequest('/notifications/read-all', { method: 'POST' });
                    void loadData();
                    void refreshNotifications();
                  }}
                  className="btn-secondary text-xs"
                >
                  <CheckCheck className="h-3.5 w-3.5" /> Прочитать все
                </button>
              )}
            </div>
            {notifs.items.length === 0 ? (
              <div className="card py-10 text-center text-sm text-ink/60">Уведомлений пока нет.</div>
            ) : (
              notifs.items.map((n) => (
                <div
                  key={n.id}
                  onClick={async () => {
                    if (!n.is_read) {
                      await apiRequest(`/notifications/${n.id}/read`, { method: 'POST' });
                      void loadData();
                      void refreshNotifications();
                    }
                  }}
                  className={`card cursor-pointer p-4 transition ${
                    n.is_read ? 'opacity-70' : 'border-moss-700/30 bg-moss-50/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-bold text-moss-900">{n.title}</p>
                    <span className="text-[11px] text-ink/50">{formatDateTime(n.created_at)}</span>
                  </div>
                  <p className="mt-1 text-xs text-ink/75">{n.message}</p>
                </div>
              ))
            )}
          </div>

          <div className="card space-y-3 p-5 lg:col-span-4">
            <h3 className="font-display text-xl font-bold text-moss-900">Настройки уведомлений</h3>
            {prefs.map((p) => (
              <label key={p.notification_type} className="flex cursor-pointer items-center justify-between gap-2 text-xs">
                <span>{NOTIF_LABELS[p.notification_type] ?? p.notification_type}</span>
                <input
                  type="checkbox"
                  checked={p.enabled}
                  onChange={(e) => handleTogglePref(p.notification_type, e.target.checked)}
                  className="h-4 w-4 accent-moss-700"
                />
              </label>
            ))}
          </div>
        </div>
      )}

      {/* COMPLAINTS TAB */}
      {tab === 'complaints' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form onSubmit={handleCreateComplaint} className="card space-y-3 p-5 lg:col-span-5">
            <h2 className="font-display text-2xl font-bold text-moss-900">Подать обращение / жалобу</h2>
            <select
              value={compTarget}
              onChange={(e) => setCompTarget(e.target.value as 'product' | 'staff')}
              className="input-field"
            >
              <option value="product">На объявление / товар</option>
              <option value="staff">На обслуживание / сотрудника</option>
            </select>
            <input
              required
              minLength={3}
              value={compReason}
              onChange={(e) => setCompReason(e.target.value)}
              placeholder="Краткая причина"
              className="input-field"
            />
            <textarea
              required
              minLength={5}
              rows={3}
              value={compDesc}
              onChange={(e) => setCompDesc(e.target.value)}
              placeholder="Подробно опишите ситуацию"
              className="input-field"
            />
            <button type="submit" className="btn-primary w-full">
              Отправить обращение
            </button>
          </form>

          <div className="space-y-3 lg:col-span-7">
            <h2 className="font-display text-2xl font-bold text-moss-900">Мои обращения</h2>
            {complaints.length === 0 ? (
              <div className="card py-10 text-center text-sm text-ink/60">Обращений не поступало.</div>
            ) : (
              complaints.map((c) => (
                <div key={c.id} className="card space-y-2 p-4">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-moss-900">{c.reason}</span>
                    <span className="badge bg-cream text-moss-800">{c.status}</span>
                  </div>
                  <p className="text-xs text-ink/75">{c.description}</p>
                  {c.manager_comment && (
                    <p className="rounded-xl bg-moss-50 p-2.5 text-xs text-moss-900">
                      <strong>Ответ руководства:</strong> {c.manager_comment}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
