# `romashka`

> **Правило разбиения:** общая страница БД хранится отдельным файлом `07-db/romashka.md`. Описание **каждой таблицы** вынесено в собственный документ `07-db/1.X-romashka.<table_name>.md` по шаблону `07-db-table.md`.

- **Метки:** `db=romashka`

<details>
<summary>История изменений</summary>

| Дата | Описание изменений |
| :--- | :--- |
| 2026-12-29 | `[Разработка описания]` Первичная реляционная модель данных MVP (15 таблиц, PostgreSQL 15+, миграция `0001_initial_schema`) |
| 2026-12-30 | `[Описание изменений]` Разделение схемы БД на общую страницу БД и 15 отдельных документов таблиц по обновлённому стандарту харнесса SDD |

</details>

<details>
<summary>Оглавление</summary>

1. Общая информация
2. Модель данных

</details>

---

## 1. Общая информация

БД `romashka` — `[Факт]` реляционная база данных веб-сервиса цветочного магазина «Ромашка», хранящая каталог товаров и компонентов конструктора букетов, остатки, заказы, платежи/чеки/возвраты, учётные записи пользователей и сотрудников, избранное, отзывы, обращения/жалобы, заявки на пополнение, акции/новости, реквизиты магазина и внутренние уведомления.
- **Реализуемые требования:** `FR-01`–`FR-14`, `NFR-01`, `NFR-02`, `NFR-04`, `NFR-06`.
- **СУБД:** `PostgreSQL 15+` *(продакшен — управляемый Supabase PostgreSQL в регионе `eu-north-1`, Transaction Pooler порт `6543`; в автотестах `pytest` совместима с `SQLite` через SQLAlchemy 2.0)*.
- **Миграции:** `Alembic` (`backend/alembic/versions/0001_initial_schema.py`), накат `alembic upgrade head`, откат `alembic downgrade base`.

Имеет следующие таблицы:
- `1.1` [Таблица `users`](./1.1-romashka.users.md) — учётные записи покупателей и сотрудников
- `1.2` [Таблица `password_reset_codes`](./1.2-romashka.password_reset_codes.md) — коды симулятора восстановления пароля и счётчики попыток
- `1.3` [Таблица `store_settings`](./1.3-romashka.store_settings.md) — контакты, график работы и юридические реквизиты магазина (singleton `id = 1`)
- `1.4` [Таблица `products`](./1.4-romashka.products.md) — объявления каталога и компоненты конструктора букетов
- `1.5` [Таблица `favorites`](./1.5-romashka.favorites.md) — избранные товары покупателей
- `1.6` [Таблица `orders`](./1.6-romashka.orders.md) — заказы (гостевые и авторизованные)
- `1.7` [Таблица `order_items`](./1.7-romashka.order_items.md) — позиции заказа со снимком цен и состава авторского букета
- `1.8` [Таблица `order_events`](./1.8-romashka.order_events.md) — аудит переходов статусов и действий по заказу
- `1.9` [Таблица `payments`](./1.9-romashka.payments.md) — платежи, электронные чеки и возвраты (без карт и CVV)
- `1.10` [Таблица `reviews`](./1.10-romashka.reviews.md) — отзывы и оценки по завершённым заказам
- `1.11` [Таблица `complaints`](./1.11-romashka.complaints.md) — жалобы и обращения покупателей
- `1.12` [Таблица `restock_requests`](./1.12-romashka.restock_requests.md) — заявки на пополнение остатков и накладные
- `1.13` [Таблица `promos`](./1.13-romashka.promos.md) — акции и новости магазина
- `1.14` [Таблица `notifications`](./1.14-romashka.notifications.md) — внутренние уведомления пользователей и сотрудников
- `1.15` [Таблица `notification_preferences`](./1.15-romashka.notification_preferences.md) — персональные настройки типов уведомлений

---

## 2. Модель данных

- **Ссылка на `dbdiagram.io`:** `[Нет данных]` *(модель поддерживается напрямую в DBML и Mermaid ниже)*
- **Экспорт схемы (`ER-диаграмма`):**

```mermaid
erDiagram
    users ||--o{ password_reset_codes : resets
    users ||--o{ products : creates
    users ||--o{ favorites : saves
    products ||--o{ favorites : saved_in
    users ||--o{ orders : places
    orders ||--|{ order_items : contains
    products ||--o{ order_items : referenced_by
    orders ||--|{ order_events : logs
    users ||--o{ order_events : performs
    orders ||--o{ payments : has
    orders ||--o| reviews : receives
    users ||--o{ reviews : writes
    users ||--o{ complaints : submits
    users ||--o{ complaints : handles
    products ||--o{ complaints : subject_of
    products ||--o{ restock_requests : replenishes
    users ||--o{ restock_requests : requests_or_approves
    users ||--o{ promos : publishes
    users ||--o{ notifications : receives
    users ||--o{ notification_preferences : configures
```

<details>
<summary>Схема (DBML из редактора dbdiagram.io)</summary>

```dbml
Table users {
  id integer [pk, increment]
  profile_number varchar(32) [unique, not null]
  email varchar(255) [unique, not null]
  password_hash varchar(255) [not null]
  role varchar(20) [not null, default: 'customer'] // customer | florist | manager
  first_name varchar(100) [not null]
  last_name varchar(100)
  phone varchar(32)
  is_active boolean [not null, default: true]
  deleted_at timestamptz
  created_at timestamptz [not null]
  updated_at timestamptz [not null]
}

Table password_reset_codes {
  id integer [pk, increment]
  user_id integer [not null, ref: > users.id]
  code varchar(6) [not null]
  attempts integer [not null, default: 0]
  request_count integer [not null, default: 1]
  locked_until timestamptz
  next_allowed_at timestamptz
  expires_at timestamptz [not null]
  used_at timestamptz
  created_at timestamptz [not null]
}

Table store_settings {
  id integer [pk]
  name varchar(200) [not null]
  legal_address varchar(300) [not null]
  actual_address varchar(300) [not null]
  working_hours varchar(200) [not null]
  phone varchar(32) [not null]
  inn varchar(12) [not null]
  kpp varchar(9)
  okpo varchar(10)
  ogrn varchar(15) [not null]
  bik varchar(9) [not null]
  updated_at timestamptz [not null]
}

Table products {
  id integer [pk, increment]
  title varchar(200) [not null]
  slug varchar(220) [unique, not null]
  description text [not null]
  product_type varchar(20) [not null] // mono | box | basket | single | wrap | accessory
  flower_composition text [not null, default: '[]']
  image_url varchar(500) [not null]
  price numeric(12,2) [not null]
  promo_price numeric(12,2)
  is_promo boolean [not null, default: false]
  is_ready boolean [not null, default: true]
  is_builder_component boolean [not null, default: false]
  stock_qty integer [not null, default: 0]
  status varchar(20) [not null, default: 'published'] // draft | published | deleted
  created_by integer [ref: > users.id]
  deleted_at timestamptz
  created_at timestamptz [not null]
  updated_at timestamptz [not null]
}

Table favorites {
  id integer [pk, increment]
  user_id integer [not null, ref: > users.id]
  product_id integer [not null, ref: > products.id]
  created_at timestamptz [not null]
}

Table orders {
  id integer [pk, increment]
  order_number varchar(32) [unique, not null]
  user_id integer [ref: > users.id]
  guest_token varchar(64)
  idempotency_key varchar(64) [unique]
  customer_name varchar(100) [not null]
  customer_phone varchar(32) [not null]
  customer_email varchar(255)
  delivery_type varchar(20) [not null] // pickup | delivery
  delivery_address varchar(300)
  desired_at timestamptz [not null]
  comment text
  status varchar(20) [not null, default: 'new'] // new | in_progress | ready | completed | cancelled
  payment_option varchar(20) [not null] // prepayment | full
  payment_status varchar(24) [not null, default: 'unpaid'] // unpaid | prepaid | paid | refunded | partially_retained
  subtotal_amount numeric(12,2) [not null]
  delivery_fee numeric(12,2) [not null]
  total_amount numeric(12,2) [not null]
  min_prepayment_amount numeric(12,2) [not null]
  paid_amount numeric(12,2) [not null, default: 0]
  refund_amount numeric(12,2) [not null, default: 0]
  retained_amount numeric(12,2) [not null, default: 0]
  cancel_reason text
  created_at timestamptz [not null]
  updated_at timestamptz [not null]
}

Table order_items {
  id integer [pk, increment]
  order_id integer [not null, ref: > orders.id]
  item_type varchar(20) [not null] // product | custom_bouquet
  product_id integer [ref: > products.id]
  title_snapshot varchar(200) [not null]
  image_snapshot varchar(500)
  unit_price numeric(12,2) [not null]
  quantity integer [not null]
  line_total numeric(12,2) [not null]
  custom_config_json text
}

Table order_events {
  id integer [pk, increment]
  order_id integer [not null, ref: > orders.id]
  actor_user_id integer [ref: > users.id]
  actor_role varchar(20) [not null]
  from_status varchar(20)
  to_status varchar(20) [not null]
  note text
  created_at timestamptz [not null]
}

Table payments {
  id integer [pk, increment]
  order_id integer [not null, ref: > orders.id]
  amount numeric(12,2) [not null]
  method varchar(20) [not null] // card | sbp | sberpay | tpay
  status varchar(20) [not null] // paid | failed | refunded
  receipt_number varchar(64) [unique]
  note text
  created_at timestamptz [not null]
}

Table reviews {
  id integer [pk, increment]
  order_id integer [unique, not null, ref: > orders.id]
  user_id integer [not null, ref: > users.id]
  rating integer [not null] // 1..5
  text text [not null]
  photo_url varchar(500)
  created_at timestamptz [not null]
}

Table complaints {
  id integer [pk, increment]
  user_id integer [not null, ref: > users.id]
  target_type varchar(20) [not null] // product | staff
  product_id integer [ref: > products.id]
  reason varchar(120) [not null]
  description text [not null]
  photo_url varchar(500)
  status varchar(20) [not null, default: 'new'] // new | in_progress | resolved
  manager_comment text
  handled_by integer [ref: > users.id]
  created_at timestamptz [not null]
  updated_at timestamptz [not null]
}

Table restock_requests {
  id integer [pk, increment]
  product_id integer [not null, ref: > products.id]
  requested_by integer [not null, ref: > users.id]
  approved_by integer [ref: > users.id]
  quantity integer [not null]
  total_cost numeric(12,2) [not null]
  comment text
  status varchar(20) [not null, default: 'pending'] // pending | approved | needs_revision | rejected
  decision_comment text
  invoice_number varchar(64) [unique]
  created_at timestamptz [not null]
  updated_at timestamptz [not null]
}

Table promos {
  id integer [pk, increment]
  title varchar(200) [not null]
  description text [not null]
  image_url varchar(500)
  badge_text varchar(60)
  status varchar(20) [not null, default: 'published'] // draft | published | deleted
  created_by integer [ref: > users.id]
  deleted_at timestamptz
  created_at timestamptz [not null]
  updated_at timestamptz [not null]
}

Table notifications {
  id integer [pk, increment]
  user_id integer [not null, ref: > users.id]
  notification_type varchar(32) [not null]
  title varchar(200) [not null]
  message text [not null]
  is_read boolean [not null, default: false]
  related_entity_type varchar(32)
  related_entity_id integer
  created_at timestamptz [not null]
}

Table notification_preferences {
  id integer [pk, increment]
  user_id integer [not null, ref: > users.id]
  notification_type varchar(32) [not null]
  enabled boolean [not null, default: true]
}
```

</details>
