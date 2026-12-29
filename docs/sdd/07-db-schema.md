# 07. Описание схемы БД — `romashka` (`PostgreSQL`)

<details>
<summary>История изменений</summary>

| Дата | Описание изменений |
| :--- | :--- |
| 2026-12-29 | Первичная реляционная модель данных MVP (15 таблиц, PostgreSQL 15+, Alembic) |
| 2026-12-29 | Исправлена ссылка FK `favorites.product_id -> products.id` по итогам Review Gate |

</details>

<details>
<summary>Оглавление</summary>

1. Общая информация
2. Модель данных (ER-диаграмма и DBML)
3. Описание таблиц
4. Миграции и стратегия отката

</details>

---

## 1. Общая информация

- **Назначение БД:** Хранение каталога, остатков, заказов, платежей/возвратов, пользователей, избранного, отзывов, жалоб, заявок на пополнение, акций, реквизитов магазина и уведомлений цветочного магазина «Ромашка».
- **Реализуемые требования:** `FR-01`–`FR-14`, `NFR-01`, `NFR-02`, `NFR-04`, `NFR-06`.
- **СУБД:** `PostgreSQL 15+` (локальные тесты совместимы с `SQLite` через SQLAlchemy 2.0; продакшен — управляемый `PostgreSQL` на Supabase / Neon).
- **Список таблиц:**
  - `1.1` `users` — учётные записи пользователей и сотрудников
  - `1.2` `password_reset_codes` — коды симулятора восстановления пароля и счётчики попыток
  - `1.3` `store_settings` — реквизиты, контакты и график работы магазина (singleton id=1)
  - `1.4` `products` — объявления каталога и компоненты конструктора букетов
  - `1.5` `favorites` — избранные товары покупателей
  - `1.6` `orders` — заказы (гостевые и авторизованные)
  - `1.7` `order_items` — позиции заказа (готовые товары и авторские букеты)
  - `1.8` `order_events` — журнал переходов статусов и действий по заказу
  - `1.9` `payments` — платежи, чеки, возвраты и удержания (без номеров карт и CVV)
  - `1.10` `reviews` — отзывы и оценки (1 отзыв на завершённый заказ)
  - `1.11` `complaints` — жалобы/обращения покупателей
  - `1.12` `restock_requests` — заявки на пополнение остатков и накладные
  - `1.13` `promos` — новости и акции магазина
  - `1.14` `notifications` — внутренние уведомления
  - `1.15` `notification_preferences` — настройки каналов/типов уведомлений пользователей

---

## 2. Модель данных

```mermaid
erDiagram
    users ||--o{ favorites : has
    products ||--o{ favorites : in
    users ||--o{ orders : places
    orders ||--|{ order_items : contains
    products ||--o{ order_items : referenced_by
    orders ||--|{ order_events : logs
    orders ||--o{ payments : has
    orders ||--o| reviews : receives
    users ||--o{ reviews : writes
    users ||--o{ complaints : submits
    products ||--o{ restock_requests : replenishes
    users ||--o{ restock_requests : requests_or_approves
    users ||--o{ notifications : receives
    users ||--o{ notification_preferences : configures
```

<details>
<summary>Схема (DBML)</summary>

```dbml
Table users {
  id integer [pk, increment]
  profile_number varchar(32) [unique, not null]
  email varchar(255) [unique, not null]
  password_hash varchar(255) [not null]
  role varchar(20) [not null] // customer | florist | manager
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
  flower_composition text [not null] // JSON array of flower tags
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
  payment_status varchar(24) [not null, default: 'unpaid']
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
  status varchar(20) [not null] // pending | approved | needs_revision | rejected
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

---

## 3. Описание ключевых таблиц и инвариантов

### 1.1 `users`
- **Индексы и ограничения:** `PK(id)`, `UNIQUE(email)`, `UNIQUE(profile_number)`, `CHECK(role IN ('customer', 'florist', 'manager'))`.
- **Безопасность:** `password_hash` хранит только солёный хеш; при удалении аккаунта (БТ 3.2) `is_active = false`, `deleted_at = now()`, `email = 'deleted_' || id || '@anonymized.local'`, `first_name = 'Удалённый пользователь'`, `last_name = NULL`, `phone = NULL`.

### 1.4 `products`
- **Индексы и ограничения:** `PK(id)`, `UNIQUE(slug)`, `CHECK(stock_qty >= 0)`, `CHECK(price >= 0)`, `CHECK(promo_price IS NULL OR promo_price >= 0)`, индекс `(status, product_type, stock_qty)`.
- **Атомарность остатков (`NFR-04`):** списание выполняется в транзакции через `UPDATE products SET stock_qty = stock_qty - :qty WHERE id = :id AND status = 'published' AND stock_qty >= :qty`; при `rowcount == 0` транзакция откатывается и API возвращает `409 Conflict` (`INSUFFICIENT_STOCK`).

### 1.6 `orders` + 1.7 `order_items` + 1.8 `order_events` + 1.9 `payments`
- **Индексы и ограничения:** `PK(id)`, `UNIQUE(order_number)`, `UNIQUE(idempotency_key)`, `CHECK(total_amount >= 0)`, `CHECK(paid_amount >= 0)`, `CHECK(refund_amount >= 0)`, `CHECK(retained_amount >= 0)`.
- **PCI DSS (`NFR-01`):** таблица `payments` принципиально не содержит колонок номера карты, срока действия или CVV.
- **Снимок позиций:** `order_items` фиксирует `title_snapshot`, `unit_price` и `custom_config_json` на момент заказа, чтобы последующее редактирование товара в каталоге не искажало историю заказов и финансовую отчётность.

### 1.10 `reviews`
- **Индексы и ограничения:** `PK(id)`, `UNIQUE(order_id)` (ровно один отзыв на заказ), `CHECK(rating BETWEEN 1 AND 5)`.

### 1.12 `restock_requests`
- **Индексы и ограничения:** `PK(id)`, `UNIQUE(invoice_number)`, `CHECK(quantity > 0)`, `CHECK(total_cost >= 0)`.

### 1.5 `favorites` и 1.15 `notification_preferences`
- **Индексы и ограничения:** `UNIQUE(user_id, product_id)` в `favorites`; `UNIQUE(user_id, notification_type)` в `notification_preferences`.

---

## 4. Миграции и стратегия отката

- **Инструмент миграций:** `Alembic` (`backend/alembic/versions/0001_initial_schema.py`).
- **Накат:** `alembic upgrade head` (идемпотентно создаёт все 15 таблиц, индексы и `CHECK`-ограничения).
- **Откат:** `alembic downgrade base` (удаляет таблицы в обратном порядке зависимостей FK).
- **Обратная совместимость:** проект greenfield (`AS IS` БД отсутствует), начальная миграция не затрагивает существующие данные.
