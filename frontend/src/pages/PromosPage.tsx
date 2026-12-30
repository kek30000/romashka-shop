import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Tag } from 'lucide-react';
import { apiRequest } from '../api/client';
import { formatDateTime, type Promo } from '../types/api';
import { OptimizedImage } from '../components/OptimizedImage';

export const PromosPage: React.FC = () => {
  const [promos, setPromos] = useState<Promo[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<Promo[]>('/promos')
      .then(setPromos)
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blush-600">Новости и скидки</p>
        <h1 className="font-display text-4xl font-bold text-moss-900">Акции цветочной мастерской</h1>
      </div>

      {loading ? (
        <div className="grid gap-5 md:grid-cols-2">
          {[1, 2].map((i) => (
            <div key={i} className="card h-64 animate-pulse bg-cream/60" />
          ))}
        </div>
      ) : promos.length === 0 ? (
        <div className="card py-14 text-center text-sm text-ink/60">Активных акций пока нет.</div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {promos.map((pr) => (
            <article key={pr.id} className="card flex flex-col overflow-hidden sm:flex-row">
              {pr.image_url && (
                <OptimizedImage
                  src={pr.image_url}
                  alt={pr.title}
                  width={420}
                  height={420}
                  sizes="(max-width: 640px) 92vw, 176px"
                  className="h-48 w-full object-cover sm:h-auto sm:w-44"
                />
              )}
              <div className="flex flex-1 flex-col justify-between p-5">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    {pr.badge_text ? (
                      <span className="badge bg-chamomile-100 text-moss-900">
                        <Tag className="h-3 w-3" /> {pr.badge_text}
                      </span>
                    ) : (
                      <span />
                    )}
                    <span className="text-[11px] text-ink/45">{formatDateTime(pr.created_at)}</span>
                  </div>
                  <h2 className="font-display mt-2 text-2xl font-bold leading-snug text-moss-900">
                    {pr.title}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-ink/70">{pr.description}</p>
                </div>
                <Link
                  to="/catalog"
                  className="mt-4 inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-moss-700 hover:text-moss-900"
                >
                  Перейти в каталог <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
