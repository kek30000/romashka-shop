import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  CreditCard,
  Minus,
  Plus,
  Receipt,
  ShieldCheck,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import { apiRequest, ApiError } from '../api/client';
import { formatDateTime, formatRub, ORDER_STATUS_LABELS, PAYMENT_STATUS_LABELS, type Order } from '../types/api';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

function defaultDesiredLocal(): string {
  const d = new Date(Date.now() + 4 * 3600 * 1000);
  d.setMinutes(0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:00`;
}

export const CartCheckoutPage: React.FC = () => {
  const { items, subtotal, updateQty, removeItem, clearCart } = useCart();
  const { user, refreshNotifications } = useAuth();
  const { showToast } = useToast();

  const [step, setStep] = useState<'cart' | 'confirm' | 'pay' | 'done'>('cart');
  const [customerName, setCustomerName] = useState(user?.first_name ?? '');
  const [customerPhone, setCustomerPhone] = useState(user?.phone ?? '+7 (900) 000-00-00');
  const [customerEmail, setCustomerEmail] = useState(user?.email ?? '');
  const [deliveryType, setDeliveryType] = useState<'pickup' | 'delivery'>('delivery');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [desiredAt, setDesiredAt] = useState(defaultDesiredLocal);
  const [paymentOption, setPaymentOption] = useState<'prepayment' | 'full'>('prepayment');
  const [comment, setComment] = useState('');
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const [submitting, setSubmitting] = useState(false);
  const [createdOrder, setCreatedOrder] = useState<Order | null>(null);
  const [idemKey, setIdemKey] = useState(() => `web-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);

  // Payment simulator state
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<'card' | 'sbp' | 'sberpay' | 'tpay'>('sbp');
  const [simOutcome, setSimOutcome] = useState<'success' | 'fail'>('success');
  const [paying, setPaying] = useState(false);

  const deliveryFee = useMemo(() => {
    if (deliveryType === 'pickup' || subtotal >= 5000 || subtotal === 0) return 0;
    return 500;
  }, [deliveryType, subtotal]);
  const grandTotal = subtotal + deliveryFee;
  const minPrepay = Math.round(grandTotal * 0.3 * 100) / 100;

  const validateCheckout = (): boolean => {
    const errs: Record<string, string> = {};
    if (customerName.trim().length < 2) errs.customerName = 'Укажите имя (минимум 2 символа)';
    if (customerPhone.trim().length < 7) errs.customerPhone = 'Укажите корректный номер телефона';
    if (deliveryType === 'delivery' && deliveryAddress.trim().length < 5) {
      errs.deliveryAddress = 'Укажите адрес доставки';
    }
    if (!desiredAt) errs.desiredAt = 'Выберите дату и время готовности';
    setFormErrors(errs);
    if (Object.keys(errs).length > 0) {
      showToast('Заполните обязательные поля', 'error');
      return false;
    }
    return true;
  };

  const handleConfirmOrder = async () => {
    setSubmitting(true);
    try {
      const order = await apiRequest<Order>('/orders', {
        method: 'POST',
        headers: { 'Idempotency-Key': idemKey },
        body: {
          customer_name: customerName.trim(),
          customer_phone: customerPhone.trim(),
          customer_email: customerEmail.trim() || null,
          delivery_type: deliveryType,
          delivery_address: deliveryType === 'delivery' ? deliveryAddress.trim() : null,
          desired_at: new Date(desiredAt).toISOString(),
          payment_option: paymentOption,
          comment: comment.trim() || null,
          items: items.map((it) =>
            it.item_type === 'product'
              ? { item_type: 'product', product_id: it.product_id, quantity: it.quantity }
              : { item_type: 'custom_bouquet', quantity: it.quantity, custom_bouquet: it.custom_bouquet },
          ),
        },
      });
      setCreatedOrder(order);
      setPayAmount(
        order.payment_option === 'prepayment'
          ? String(order.min_prepayment_amount)
          : String(order.total_amount),
      );
      clearCart();
      setIdemKey(`web-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
      setStep('pay');
      void refreshNotifications();
      showToast(`Заказ ${order.order_number} оформлен! Перейдите к оплате.`);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Ошибка оформления заказа', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSimulatePay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createdOrder) return;
    setPaying(true);
    try {
      const updated = await apiRequest<Order>(`/orders/${createdOrder.id}/pay`, {
        method: 'POST',
        body: {
          amount: Number(payAmount),
          method: payMethod,
          simulate_outcome: simOutcome,
          guest_token: createdOrder.guest_token,
        },
      });
      setCreatedOrder(updated);
      setStep('done');
      void refreshNotifications();
      showToast('Заказ успешно оплачен!');
    } catch (err) {
      showToast(
        err instanceof ApiError ? err.message : 'Оплата не прошла, попробуйте снова или обратитесь в банк',
        'error',
      );
    } finally {
      setPaying(false);
    }
  };

  if (step === 'done' && createdOrder) {
    const lastReceipt = [...createdOrder.payments].reverse().find((p) => p.status === 'paid');
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="card space-y-5 p-6 text-center sm:p-8">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-moss-50 text-moss-700">
            <CheckCircle2 className="h-8 w-8" />
          </span>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-moss-700">Заказ успешно оплачен</p>
            <h1 className="font-display mt-1 text-4xl font-bold text-moss-900">
              Заказ {createdOrder.order_number}
            </h1>
            <p className="mt-2 text-sm text-ink/70">
              Флористы уже получили заявку. Статус:{' '}
              <strong>{ORDER_STATUS_LABELS[createdOrder.status]}</strong> ({PAYMENT_STATUS_LABELS[createdOrder.payment_status]}).
            </p>
          </div>

          {lastReceipt && (
            <div className="rounded-2xl border border-dashed border-moss-700/30 bg-linen p-4 text-left text-xs">
              <div className="mb-2 flex items-center gap-2 font-bold text-moss-900">
                <Receipt className="h-4 w-4 text-moss-700" />
                Электронный чек № {lastReceipt.receipt_number}
              </div>
              <div className="grid grid-cols-2 gap-y-1 text-ink/75">
                <span>Оплачено:</span>
                <span className="text-right font-semibold">{formatRub(lastReceipt.amount)}</span>
                <span>Итого по заказу:</span>
                <span className="text-right font-semibold">{formatRub(createdOrder.total_amount)}</span>
                <span>Способ оплаты:</span>
                <span className="text-right uppercase">{lastReceipt.method}</span>
                <span>Дата:</span>
                <span className="text-right">{formatDateTime(lastReceipt.created_at)}</span>
              </div>
            </div>
          )}

          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link to="/catalog" className="btn-primary">
              Вернуться в каталог
            </Link>
            {user && (
              <Link to="/account" className="btn-secondary">
                История заказов в ЛК
              </Link>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (step === 'pay' && createdOrder) {
    const remaining = Math.max(0, createdOrder.total_amount - createdOrder.paid_amount);
    return (
      <div className="mx-auto max-w-xl space-y-6">
        <div className="card space-y-5 p-6 sm:p-8">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-moss-700">Платёжный симулятор</p>
              <h1 className="font-display text-3xl font-bold text-moss-900">Оплата {createdOrder.order_number}</h1>
            </div>
            <CreditCard className="h-7 w-7 text-moss-700" />
          </div>

          <div className="rounded-2xl bg-linen p-4 text-sm">
            <div className="flex justify-between">
              <span className="text-ink/70">Итого к оплате (с доставкой):</span>
              <span className="font-bold text-moss-900">{formatRub(createdOrder.total_amount)}</span>
            </div>
            {createdOrder.payment_option === 'prepayment' && (
              <div className="mt-1 flex justify-between text-xs text-moss-700">
                <span>Минимальная предоплата (30%):</span>
                <span className="font-semibold">{formatRub(createdOrder.min_prepayment_amount)}</span>
              </div>
            )}
          </div>

          <form onSubmit={handleSimulatePay} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-ink/75">
                Сумма платежа (₽)
                {createdOrder.payment_option === 'prepayment' && ' — можно внести больше минимума'}
              </label>
              <input
                type="number"
                step="0.01"
                min={createdOrder.payment_option === 'prepayment' ? createdOrder.min_prepayment_amount : remaining}
                max={remaining}
                readOnly={createdOrder.payment_option === 'full'}
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className="input-field font-bold"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink/75">Способ оплаты</label>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: 'sbp', label: 'СБП' },
                  { id: 'card', label: 'Банковская карта' },
                  { id: 'sberpay', label: 'SberPay' },
                  { id: 'tpay', label: 'T-Pay' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setPayMethod(m.id as typeof payMethod)}
                    className={`rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                      payMethod === m.id
                        ? 'border-moss-700 bg-moss-50 text-moss-900'
                        : 'border-moss-900/10 hover:bg-cream'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-chamomile-500/40 bg-chamomile-100/50 p-3 text-xs">
              <p className="font-semibold text-moss-900">Режим учебного симулятора</p>
              <div className="mt-2 flex gap-4">
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="radio"
                    checked={simOutcome === 'success'}
                    onChange={() => setSimOutcome('success')}
                  />
                  Успешная оплата
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="radio"
                    checked={simOutcome === 'fail'}
                    onChange={() => setSimOutcome('fail')}
                  />
                  Имитировать отказ банка
                </label>
              </div>
              <p className="mt-1.5 flex items-center gap-1 text-[11px] text-ink/65">
                <ShieldCheck className="h-3.5 w-3.5 text-moss-700" />
                Номера банковских карт и CVV не запрашиваются и не сохраняются (NFR-01).
              </p>
            </div>

            <button type="submit" disabled={paying} className="btn-primary w-full py-3">
              {paying ? 'Обрабатываем платёж...' : `Оплатить ${formatRub(Number(payAmount) || 0)}`}
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="card py-16 text-center">
        <ShoppingBag className="mx-auto mb-3 h-10 w-10 text-moss-700/40" />
        <h1 className="font-display text-3xl font-bold text-moss-900">Корзина пока пуста</h1>
        <p className="mt-1 text-sm text-ink/65">Выберите готовый букет или соберите собственный в конструкторе.</p>
        <div className="mt-6 flex justify-center gap-3">
          <Link to="/catalog" className="btn-primary">
            Открыть каталог
          </Link>
          <Link to="/builder" className="btn-secondary">
            Конструктор букета
          </Link>
        </div>
      </div>
    );
  }

  if (step === 'confirm') {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="card space-y-5 p-6 sm:p-8">
          <h1 className="font-display text-3xl font-bold text-moss-900">Проверьте данные заказа</h1>

          <div className="space-y-2 rounded-2xl bg-linen p-4 text-sm">
            <p>
              <span className="text-ink/60">Получатель:</span> <strong>{customerName}</strong> ({customerPhone})
            </p>
            <p>
              <span className="text-ink/60">Получение:</span>{' '}
              <strong>
                {deliveryType === 'pickup' ? 'Самовывоз из магазина' : `Доставка: ${deliveryAddress}`}
              </strong>
            </p>
            <p>
              <span className="text-ink/60">Желаемое время:</span> <strong>{formatDateTime(desiredAt)}</strong>
            </p>
            <p>
              <span className="text-ink/60">Оплата:</span>{' '}
              <strong>
                {paymentOption === 'prepayment'
                  ? `Предоплата (от ${formatRub(minPrepay)})`
                  : `Полная оплата (${formatRub(grandTotal)})`}
              </strong>
            </p>
            {comment && (
              <p>
                <span className="text-ink/60">Комментарий:</span> {comment}
              </p>
            )}
          </div>

          <ul className="divide-y divide-moss-900/10 text-sm">
            {items.map((it) => (
              <li key={it.key} className="flex items-start justify-between gap-4 py-2.5">
                <span className="flex-1">
                  {it.title} × {it.quantity}
                </span>
                <span className="shrink-0 font-semibold">{formatRub(it.unit_price * it.quantity)}</span>
              </li>
            ))}
            <li className="flex justify-between py-2.5 text-ink/70">
              <span>Доставка</span>
              <span>{deliveryFee === 0 ? 'Бесплатно' : formatRub(deliveryFee)}</span>
            </li>
            <li className="flex justify-between py-2.5 text-base font-bold text-moss-900">
              <span>Итого</span>
              <span>{formatRub(grandTotal)}</span>
            </li>
          </ul>

          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setStep('cart')} className="btn-secondary">
              Редактировать контакты и заказ
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={handleConfirmOrder}
              className="btn-primary flex-1"
            >
              {submitting ? 'Оформляем заказ...' : 'Подтвердить оформление заказа'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-moss-700">Оформление</p>
        <h1 className="font-display text-4xl font-bold text-moss-900">Корзина и заказ</h1>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Cart Items */}
        <div className="space-y-4 lg:col-span-7">
          {items.map((it) => (
            <div key={it.key} className="card flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
              <img src={it.image_url} alt={it.title} width={80} height={80} decoding="async" className="h-20 w-20 rounded-xl object-cover" />
              <div className="min-w-0 flex-1">
                <p className="font-display text-xl font-bold text-moss-900">{it.title}</p>
                {it.custom_summary?.lines && (
                  <p className="mt-0.5 text-xs text-ink/60">
                    {it.custom_summary.lines.map((l) => `${l.title} ×${l.quantity}`).join(', ')}
                  </p>
                )}
                {it.custom_summary?.gift_note && (
                  <p className="mt-0.5 text-xs italic text-moss-700">Записка: «{it.custom_summary.gift_note}»</p>
                )}
                <p className="mt-1 text-sm font-bold text-moss-800">{formatRub(it.unit_price)}</p>
              </div>
              <div className="flex items-center justify-between gap-3 sm:justify-end">
                <div className="inline-flex items-center gap-1 rounded-full border border-moss-900/15 bg-white p-0.5">
                  <button
                    type="button"
                    onClick={() => updateQty(it.key, it.quantity - 1)}
                    className="rounded-full p-1.5 hover:bg-cream"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="w-7 text-center text-xs font-bold">{it.quantity}</span>
                  <button
                    type="button"
                    onClick={() => updateQty(it.key, it.quantity + 1)}
                    className="rounded-full p-1.5 hover:bg-cream"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => removeItem(it.key)}
                  className="rounded-lg p-2 text-ink/40 hover:bg-blush-50 hover:text-blush-600"
                  aria-label="Удалить позицию"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Checkout Form */}
        <aside className="lg:col-span-5">
          <div className="card space-y-4 p-6">
            <h2 className="font-display text-2xl font-bold text-moss-900">Данные для заказа</h2>

            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-ink/75">Имя *</label>
                <input
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Ваше имя"
                  className={`input-field ${formErrors.customerName ? 'border-blush-500 ring-1 ring-blush-500' : ''}`}
                />
                {formErrors.customerName && <p className="mt-1 text-xs text-blush-600">{formErrors.customerName}</p>}
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-ink/75">Телефон *</label>
                <input
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="+7 (900) 000-00-00"
                  className={`input-field ${formErrors.customerPhone ? 'border-blush-500 ring-1 ring-blush-500' : ''}`}
                />
                {formErrors.customerPhone && (
                  <p className="mt-1 text-xs text-blush-600">{formErrors.customerPhone}</p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-ink/75">Email (опционально)</label>
                <input
                  type="email"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="input-field"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-ink/75">Способ получения *</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setDeliveryType('delivery')}
                    className={`rounded-xl border py-2 text-xs font-semibold ${
                      deliveryType === 'delivery' ? 'border-moss-700 bg-moss-50 text-moss-900' : 'border-moss-900/15'
                    }`}
                  >
                    Доставка ({subtotal >= 5000 ? '0 ₽' : '500 ₽'})
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeliveryType('pickup')}
                    className={`rounded-xl border py-2 text-xs font-semibold ${
                      deliveryType === 'pickup' ? 'border-moss-700 bg-moss-50 text-moss-900' : 'border-moss-900/15'
                    }`}
                  >
                    Самовывоз (0 ₽)
                  </button>
                </div>
              </div>

              {deliveryType === 'delivery' && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-ink/75">Адрес доставки *</label>
                  <input
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    placeholder="Город, улица, дом, квартира"
                    className={`input-field ${formErrors.deliveryAddress ? 'border-blush-500 ring-1 ring-blush-500' : ''}`}
                  />
                  {formErrors.deliveryAddress && (
                    <p className="mt-1 text-xs text-blush-600">{formErrors.deliveryAddress}</p>
                  )}
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-ink/75">Желаемые дата и время *</label>
                <input
                  type="datetime-local"
                  value={desiredAt}
                  onChange={(e) => setDesiredAt(e.target.value)}
                  className="input-field"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-ink/75">Вариант оплаты *</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentOption('prepayment')}
                    className={`rounded-xl border px-2 py-2 text-xs font-semibold ${
                      paymentOption === 'prepayment' ? 'border-moss-700 bg-moss-50 text-moss-900' : 'border-moss-900/15'
                    }`}
                  >
                    Предоплата (от 30%)
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentOption('full')}
                    className={`rounded-xl border px-2 py-2 text-xs font-semibold ${
                      paymentOption === 'full' ? 'border-moss-700 bg-moss-50 text-moss-900' : 'border-moss-900/15'
                    }`}
                  >
                    Полная оплата
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-ink/75">Комментарий к заказу</label>
                <textarea
                  rows={2}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Пожелания по сборке или доставке"
                  className="input-field"
                />
              </div>
            </div>

            <div className="space-y-1 border-t border-moss-900/10 pt-3 text-sm">
              <div className="flex justify-between text-ink/70">
                <span>Товары</span>
                <span>{formatRub(subtotal)}</span>
              </div>
              <div className="flex justify-between text-ink/70">
                <span>Доставка</span>
                <span>{deliveryFee === 0 ? 'Бесплатно' : formatRub(deliveryFee)}</span>
              </div>
              <div className="flex justify-between pt-1 text-lg font-bold text-moss-900">
                <span>Итого к оплате</span>
                <span>{formatRub(grandTotal)}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                if (validateCheckout()) setStep('confirm');
              }}
              className="btn-primary w-full py-3"
            >
              Оформить заказ
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
};
