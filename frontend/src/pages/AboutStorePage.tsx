import React, { useEffect, useState } from 'react';
import { Clock, MapPin, Phone, Star, Trash2 } from 'lucide-react';
import { apiRequest, ApiError } from '../api/client';
import { formatDateTime, type ReviewsResponse, type StoreInfo } from '../types/api';
import { useToast } from '../context/ToastContext';

export const AboutStorePage: React.FC = () => {
  const { showToast } = useToast();
  const [store, setStore] = useState<StoreInfo | null>(null);
  const [reviews, setReviews] = useState<ReviewsResponse | null>(null);

  const load = () => {
    Promise.all([apiRequest<StoreInfo>('/store'), apiRequest<ReviewsResponse>('/reviews')])
      .then(([st, rv]) => {
        setStore(st);
        setReviews(rv);
      })
      .catch(() => showToast('Не удалось загрузить информацию о магазине', 'error'));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleDeleteReview = async (id: number) => {
    try {
      await apiRequest(`/reviews/${id}`, { method: 'DELETE' });
      showToast('Отзыв удалён');
      load();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Ошибка удаления отзыва', 'error');
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-moss-700">Контакты и реквизиты</p>
        <h1 className="font-display text-4xl font-bold text-moss-900">
          {store?.name ?? 'Цветочная мастерская «Ромашка»'}
        </h1>
      </div>

      {store && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="card space-y-4 p-6 lg:col-span-7">
            <h2 className="font-display text-2xl font-bold text-moss-900">Как нас найти</h2>
            <div className="space-y-3 text-sm">
              <div className="flex items-start gap-3">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-moss-700" />
                <div>
                  <p className="font-semibold text-moss-900">Фактический адрес</p>
                  <p className="text-ink/75">{store.actual_address}</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-moss-700" />
                <div>
                  <p className="font-semibold text-moss-900">График работы</p>
                  <p className="text-ink/75">{store.working_hours}</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Phone className="mt-0.5 h-4 w-4 shrink-0 text-moss-700" />
                <div>
                  <p className="font-semibold text-moss-900">Телефон для связи</p>
                  <a href={`tel:${store.phone}`} className="font-semibold text-moss-700 hover:underline">
                    {store.phone}
                  </a>
                </div>
              </div>
            </div>
          </div>

          <div className="card space-y-3 p-6 lg:col-span-5">
            <h2 className="font-display text-2xl font-bold text-moss-900">Юридические реквизиты</h2>
            <dl className="grid grid-cols-2 gap-y-2 text-xs">
              <dt className="text-ink/55">Юр. адрес</dt>
              <dd className="font-medium text-ink">{store.legal_address}</dd>
              <dt className="text-ink/55">ИНН</dt>
              <dd className="font-mono font-medium">{store.inn}</dd>
              {store.kpp && (
                <>
                  <dt className="text-ink/55">КПП</dt>
                  <dd className="font-mono font-medium">{store.kpp}</dd>
                </>
              )}
              {store.okpo && (
                <>
                  <dt className="text-ink/55">ОКПО</dt>
                  <dd className="font-mono font-medium">{store.okpo}</dd>
                </>
              )}
              <dt className="text-ink/55">ОГРН</dt>
              <dd className="font-mono font-medium">{store.ogrn}</dd>
              <dt className="text-ink/55">БИК</dt>
              <dd className="font-mono font-medium">{store.bik}</dd>
            </dl>
          </div>
        </div>
      )}

      {/* Reviews Section */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-3xl font-bold text-moss-900">Отзывы покупателей</h2>
            <p className="text-xs text-ink/60">Оставить отзыв можно в личном кабинете после получения заказа.</p>
          </div>
          {reviews && (
            <div className="inline-flex items-center gap-2 rounded-full bg-chamomile-100 px-4 py-2 text-sm font-bold text-moss-900">
              <Star className="h-4 w-4 fill-chamomile-500 text-chamomile-600" />
              {reviews.average_rating.toFixed(1)} / 5 ({reviews.reviews_count})
            </div>
          )}
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {reviews?.items.map((r) => (
            <div key={r.id} className="card space-y-2.5 p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-semibold text-moss-900">{r.author_name}</p>
                  <p className="text-[11px] text-ink/50">{formatDateTime(r.created_at)}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-0.5 text-chamomile-600">
                    {Array.from({ length: r.rating }).map((_, idx) => (
                      <Star key={idx} className="h-3.5 w-3.5 fill-chamomile-500" />
                    ))}
                  </span>
                  {r.can_delete && (
                    <button
                      type="button"
                      onClick={() => handleDeleteReview(r.id)}
                      title="Удалить отзыв (доступно 12 часов)"
                      className="rounded-lg p-1 text-blush-500 hover:bg-blush-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
              <p className="text-sm leading-relaxed text-ink/80">{r.text}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
