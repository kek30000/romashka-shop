import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Building2,
  Check,
  Download,
  Megaphone,
  MessageSquareWarning,
  PackageCheck,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { apiRequest, ApiError, downloadProtectedFile } from '../api/client';
import {
  formatDateTime,
  formatRub,
  type Complaint,
  type Promo,
  type RestockRequest,
  type StoreInfo,
} from '../types/api';
import { useToast } from '../context/ToastContext';

interface StockReport {
  summary: { total_sku: number; total_units: number; low_stock_sku: number; inventory_value: number };
  items: {
    product_id: number;
    title: string;
    stock_qty: number;
    is_low_stock: boolean;
    effective_price: number;
    inventory_value: number;
    pending_restock_qty: number;
  }[];
}

interface FinanceReport {
  summary: {
    orders_total: number;
    gross_orders_amount: number;
    total_paid: number;
    total_refunded: number;
    total_retained: number;
    restock_expenses: number;
    net_cashflow: number;
  };
  orders: {
    order_number: string;
    created_at: string;
    customer_name: string;
    status: string;
    total_amount: number;
    paid_amount: number;
    refund_amount: number;
    retained_amount: number;
  }[];
}

export const ManagerPage: React.FC = () => {
  const { showToast } = useToast();
  const [tab, setTab] = useState<'restock' | 'promos' | 'store' | 'complaints' | 'reports'>('restock');

  const [restocks, setRestocks] = useState<RestockRequest[]>([]);
  const [promos, setPromos] = useState<Promo[]>([]);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [store, setStore] = useState<StoreInfo | null>(null);
  const [stockReport, setStockReport] = useState<StockReport | null>(null);
  const [finReport, setFinReport] = useState<FinanceReport | null>(null);

  // Promo create
  const [promoTitle, setPromoTitle] = useState('');
  const [promoDesc, setPromoDesc] = useState('');
  const [promoBadge, setPromoBadge] = useState('');

  // Store form
  const [storeForm, setStoreForm] = useState({
    name: '',
    legal_address: '',
    actual_address: '',
    working_hours: '',
    phone: '',
    inn: '',
    kpp: '',
    okpo: '',
    ogrn: '',
    bik: '',
  });

  const loadAll = useCallback(async () => {
    try {
      const [reqs, pr, cp, st, sr, fr] = await Promise.all([
        apiRequest<RestockRequest[]>('/florist/restock-requests'),
        apiRequest<Promo[]>('/manager/promos'),
        apiRequest<Complaint[]>('/manager/complaints'),
        apiRequest<StoreInfo>('/store'),
        apiRequest<StockReport>('/manager/reports/stock', { params: { format: 'json' } }),
        apiRequest<FinanceReport>('/manager/reports/finance', { params: { format: 'json' } }),
      ]);
      setRestocks(reqs);
      setPromos(pr);
      setComplaints(cp);
      setStore(st);
      setStoreForm({
        name: st.name,
        legal_address: st.legal_address,
        actual_address: st.actual_address,
        working_hours: st.working_hours,
        phone: st.phone,
        inn: st.inn,
        kpp: st.kpp ?? '',
        okpo: st.okpo ?? '',
        ogrn: st.ogrn,
        bik: st.bik,
      });
      setStockReport(sr);
      setFinReport(fr);
    } catch {
      showToast('Не удалось загрузить данные кабинета управляющего', 'error');
    }
  }, [showToast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const decideRestock = async (req: RestockRequest, decision: 'approved' | 'needs_revision' | 'rejected') => {
    let comment: string | undefined;
    if (decision === 'approved') {
      if (!window.confirm(`Согласовать заявку #${req.id} («${req.product_title}», +${req.quantity} шт.)?`)) return;
    } else {
      const inp = window.prompt('Укажите комментарий к решению (обязательно):');
      if (!inp || inp.trim().length < 3) {
        showToast('Укажите комментарий (от 3 символов)', 'error');
        return;
      }
      comment = inp.trim();
    }
    try {
      const updated = await apiRequest<RestockRequest>(`/manager/restock-requests/${req.id}/decision`, {
        method: 'POST',
        body: { decision, comment },
      });
      showToast(
        decision === 'approved'
          ? `Заказ передан на пополнение. Накладная: ${updated.invoice_number}`
          : 'Решение сохранено',
      );
      void loadAll();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Ошибка обработки заявки', 'error');
    }
  };

  const createPromo = async (status: 'published' | 'draft') => {
    try {
      await apiRequest('/manager/promos', {
        method: 'POST',
        body: {
          title: promoTitle,
          description: promoDesc,
          badge_text: promoBadge.trim() || null,
          status,
        },
      });
      setPromoTitle('');
      setPromoDesc('');
      setPromoBadge('');
      showToast(status === 'draft' ? 'Публикация сохранена в черновик' : 'Акция опубликована');
      void loadAll();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Ошибка создания публикации', 'error');
    }
  };

  const deletePromo = async (p: Promo) => {
    if (!window.confirm(`Удалить публикацию «${p.title}»?`)) return;
    await apiRequest(`/manager/promos/${p.id}`, { method: 'DELETE' });
    void loadAll();
    showToast('Публикация удалена', 'info', {
      label: 'Отменить действие',
      onClick: async () => {
        await apiRequest(`/manager/promos/${p.id}/restore`, { method: 'POST' });
        showToast('Публикация восстановлена');
        void loadAll();
      },
    });
  };

  const saveStore = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/manager/store', { method: 'PUT', body: storeForm });
      showToast('Контактная информация и реквизиты обновлены');
      void loadAll();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Заполните корректно поля', 'error');
    }
  };

  const handleComplaint = async (c: Complaint, nextStatus: 'in_progress' | 'resolved') => {
    const comment = window.prompt('Комментарий к обращению:', c.manager_comment ?? '') ?? undefined;
    try {
      await apiRequest(`/manager/complaints/${c.id}`, {
        method: 'PATCH',
        body: { status: nextStatus, manager_comment: comment },
      });
      showToast(nextStatus === 'resolved' ? 'Обращение закрыто' : 'Обращение переведено в работу');
      void loadAll();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Ошибка обработки обращения', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-moss-700">Приватный доступ • Управляющий</p>
        <h1 className="font-display text-4xl font-bold text-moss-900">Панель управления магазином</h1>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-moss-900/10 pb-3">
        {[
          {
            id: 'restock',
            label: `Согласование (${restocks.filter((r) => r.status === 'pending').length})`,
            icon: PackageCheck,
          },
          { id: 'promos', label: `Акции (${promos.length})`, icon: Megaphone },
          { id: 'store', label: 'Реквизиты магазина', icon: Building2 },
          {
            id: 'complaints',
            label: `Обращения (${complaints.filter((c) => c.status !== 'resolved').length})`,
            icon: MessageSquareWarning,
          },
          { id: 'reports', label: 'Отчёты и Excel', icon: BarChart3 },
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

      {/* RESTOCK APPROVALS */}
      {tab === 'restock' && (
        <div className="space-y-3">
          {restocks.length === 0 ? (
            <div className="card py-10 text-center text-sm text-ink/60">Заявок на пополнение пока нет.</div>
          ) : (
            restocks.map((r) => (
              <div key={r.id} className="card flex flex-wrap items-center justify-between gap-4 p-5">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-moss-900">{r.product_title}</span>
                    <span className="badge bg-cream">{r.status}</span>
                  </div>
                  <p className="text-xs text-ink/70">
                    Запросил: {r.requested_by_name} • +{r.quantity} шт. (сейчас {r.current_stock_qty} шт.) • Сумма:{' '}
                    <strong>{formatRub(r.total_cost)}</strong>
                  </p>
                  {r.comment && <p className="text-xs text-ink/60">Комментарий: {r.comment}</p>}
                  {r.invoice_number && (
                    <p className="font-mono text-xs text-moss-700">Накладная: {r.invoice_number}</p>
                  )}
                </div>
                {r.status === 'pending' && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => decideRestock(r, 'approved')}
                      className="btn-primary text-xs"
                    >
                      <Check className="h-3.5 w-3.5" /> Согласовать
                    </button>
                    <button
                      type="button"
                      onClick={() => decideRestock(r, 'needs_revision')}
                      className="btn-secondary text-xs"
                    >
                      На доработку
                    </button>
                    <button
                      type="button"
                      onClick={() => decideRestock(r, 'rejected')}
                      className="btn-danger text-xs"
                    >
                      <X className="h-3.5 w-3.5" /> Отклонить
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* PROMOS CRUD */}
      {tab === 'promos' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="card space-y-3 p-5 lg:col-span-5">
            <h2 className="font-display text-2xl font-bold text-moss-900">Новая акция или новость</h2>
            <input
              value={promoTitle}
              onChange={(e) => setPromoTitle(e.target.value)}
              placeholder="Заголовок *"
              className="input-field"
            />
            <input
              value={promoBadge}
              onChange={(e) => setPromoBadge(e.target.value)}
              placeholder="Короткий бейдж (напр. -15%)"
              className="input-field"
            />
            <textarea
              rows={3}
              value={promoDesc}
              onChange={(e) => setPromoDesc(e.target.value)}
              placeholder="Текст акции / новости *"
              className="input-field"
            />
            <div className="flex gap-2">
              <button type="button" onClick={() => createPromo('published')} className="btn-primary text-xs">
                Опубликовать
              </button>
              <button type="button" onClick={() => createPromo('draft')} className="btn-secondary text-xs">
                В черновик
              </button>
            </div>
          </div>

          <div className="space-y-3 lg:col-span-7">
            {promos.map((p) => (
              <div key={p.id} className="card flex items-start justify-between gap-3 p-4">
                <div>
                  <div className="flex items-center gap-2">
                    <strong className="text-sm text-moss-900">{p.title}</strong>
                    <span className="badge bg-cream text-[10px]">{p.status}</span>
                  </div>
                  <p className="mt-1 text-xs text-ink/70">{p.description}</p>
                </div>
                {p.status === 'deleted' ? (
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest(`/manager/promos/${p.id}/restore`, { method: 'POST' });
                      showToast('Публикация восстановлена');
                      void loadAll();
                    }}
                    className="rounded-lg p-2 text-moss-700 hover:bg-moss-50"
                  >
                    <RotateCcw className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => deletePromo(p)}
                    className="rounded-lg p-2 text-blush-500 hover:bg-blush-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* STORE INFO */}
      {tab === 'store' && store && (
        <form onSubmit={saveStore} className="card grid gap-4 p-6 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold">Наименование *</label>
            <input
              required
              value={storeForm.name}
              onChange={(e) => setStoreForm({ ...storeForm, name: e.target.value })}
              className="input-field"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Юридический адрес *</label>
            <input
              required
              value={storeForm.legal_address}
              onChange={(e) => setStoreForm({ ...storeForm, legal_address: e.target.value })}
              className="input-field"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Фактический адрес *</label>
            <input
              required
              value={storeForm.actual_address}
              onChange={(e) => setStoreForm({ ...storeForm, actual_address: e.target.value })}
              className="input-field"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">График работы *</label>
            <input
              required
              value={storeForm.working_hours}
              onChange={(e) => setStoreForm({ ...storeForm, working_hours: e.target.value })}
              className="input-field"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Телефон *</label>
            <input
              required
              value={storeForm.phone}
              onChange={(e) => setStoreForm({ ...storeForm, phone: e.target.value })}
              className="input-field"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">ИНН (10 или 12 цифр) *</label>
            <input
              required
              value={storeForm.inn}
              onChange={(e) => setStoreForm({ ...storeForm, inn: e.target.value })}
              className="input-field font-mono"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">КПП (9 цифр)</label>
            <input
              value={storeForm.kpp}
              onChange={(e) => setStoreForm({ ...storeForm, kpp: e.target.value })}
              className="input-field font-mono"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">ОКПО (8 или 10 цифр)</label>
            <input
              value={storeForm.okpo}
              onChange={(e) => setStoreForm({ ...storeForm, okpo: e.target.value })}
              className="input-field font-mono"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">ОГРН (13 или 15 цифр) *</label>
            <input
              required
              value={storeForm.ogrn}
              onChange={(e) => setStoreForm({ ...storeForm, ogrn: e.target.value })}
              className="input-field font-mono"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">БИК (9 цифр) *</label>
            <input
              required
              value={storeForm.bik}
              onChange={(e) => setStoreForm({ ...storeForm, bik: e.target.value })}
              className="input-field font-mono"
            />
          </div>
          <div className="sm:col-span-2">
            <button type="submit" className="btn-primary">
              Сохранить реквизиты
            </button>
          </div>
        </form>
      )}

      {/* COMPLAINTS */}
      {tab === 'complaints' && (
        <div className="space-y-3">
          {complaints.length === 0 ? (
            <div className="card py-10 text-center text-sm text-ink/60">Обращений и жалоб нет.</div>
          ) : (
            complaints.map((c) => (
              <div key={c.id} className="card space-y-2 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <strong className="text-moss-900">{c.reason}</strong>
                    <span className="ml-2 text-xs text-ink/55">
                      от {c.author_name} • {formatDateTime(c.created_at)}
                    </span>
                  </div>
                  <span className="badge bg-cream">{c.status}</span>
                </div>
                <p className="text-xs text-ink/80">{c.description}</p>
                {c.manager_comment && (
                  <p className="rounded-xl bg-moss-50 p-2 text-xs text-moss-900">
                    Комментарий управляющего: {c.manager_comment}
                  </p>
                )}
                {c.status !== 'resolved' && (
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleComplaint(c, 'in_progress')}
                      className="btn-secondary text-xs"
                    >
                      В работу / Отложить
                    </button>
                    <button
                      type="button"
                      onClick={() => handleComplaint(c, 'resolved')}
                      className="btn-primary text-xs"
                    >
                      Закрыть обращение
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* REPORTS & EXCEL */}
      {tab === 'reports' && (
        <div className="space-y-6">
          {/* Finance KPIs */}
          {finReport && (
            <section className="card space-y-4 p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-2xl font-bold text-moss-900">Отчёт «Финансы»</h2>
                <button
                  type="button"
                  onClick={() =>
                    downloadProtectedFile('/manager/reports/finance?format=xlsx', 'romashka_finance_report.xlsx')
                      .then(() => showToast('Отчёт «Финансы» скачан (.xlsx)'))
                      .catch(() => showToast('Ошибка загрузки отчёта', 'error'))
                  }
                  className="btn-primary text-xs"
                >
                  <Download className="h-3.5 w-3.5" /> Скачать Excel (.xlsx)
                </button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  { label: 'Поступило оплат', value: formatRub(finReport.summary.total_paid) },
                  { label: 'Возвраты клиентам', value: formatRub(finReport.summary.total_refunded) },
                  { label: 'Закупки пополнения', value: formatRub(finReport.summary.restock_expenses) },
                  { label: 'Чистый итог', value: formatRub(finReport.summary.net_cashflow) },
                ].map((k) => (
                  <div key={k.label} className="rounded-2xl bg-linen p-4">
                    <p className="text-xs text-ink/60">{k.label}</p>
                    <p className="mt-1 text-xl font-bold text-moss-900">{k.value}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Stock Report */}
          {stockReport && (
            <section className="card space-y-4 p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-2xl font-bold text-moss-900">Отчёт «Остатки»</h2>
                  <p className="text-xs text-ink/60">
                    SKU: {stockReport.summary.total_sku} • Всего единиц: {stockReport.summary.total_units} • В
                    дефиците (≤3): {stockReport.summary.low_stock_sku} • Оценка склада:{' '}
                    {formatRub(stockReport.summary.inventory_value)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    downloadProtectedFile('/manager/reports/stock?format=xlsx', 'romashka_stock_report.xlsx')
                      .then(() => showToast('Отчёт «Остатки» скачан (.xlsx)'))
                      .catch(() => showToast('Ошибка загрузки отчёта', 'error'))
                  }
                  className="btn-primary text-xs"
                >
                  <Download className="h-3.5 w-3.5" /> Скачать Excel (.xlsx)
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-moss-900/10 text-ink/60">
                    <tr>
                      <th className="py-2 pr-3">Товар</th>
                      <th className="py-2 pr-3">Остаток</th>
                      <th className="py-2 pr-3">Цена</th>
                      <th className="py-2 pr-3">Оценка</th>
                      <th className="py-2">В заявках</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-moss-900/5">
                    {stockReport.items.map((r) => (
                      <tr key={r.product_id} className={r.is_low_stock ? 'bg-blush-50/50' : ''}>
                        <td className="py-2 pr-3 font-medium text-moss-900">{r.title}</td>
                        <td className={`py-2 pr-3 font-bold ${r.is_low_stock ? 'text-blush-600' : ''}`}>
                          {r.stock_qty} шт.
                        </td>
                        <td className="py-2 pr-3">{formatRub(r.effective_price)}</td>
                        <td className="py-2 pr-3">{formatRub(r.inventory_value)}</td>
                        <td className="py-2">{r.pending_restock_qty > 0 ? `+${r.pending_restock_qty}` : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
};
