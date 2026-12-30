# 06. Описание API методов — Цветочный магазин «Ромашка» (MVP)

<details>
<summary>История изменений</summary>

| Дата | Описание изменений |
| :--- | :--- |
| 2026-12-29 | Первичное описание REST API контрактов MVP (`FastAPI`, префикс `/api/v1`) |
| 2026-12-29 | По итогам Review Gate добавлена поддержка отмены гостевого заказа по `guest_token` и уточнена уникальность email при редактировании профиля |
| 2026-12-30 | Добавлен агрегированный эндпоинт `GET /api/v1/home` с CDN-кешированием для анонимных запросов (оптимизация критического пути загрузки главной страницы) |

</details>

<details>
<summary>Оглавление</summary>

1. Общая информация и соглашения
2. Реестр эндпоинтов по доменам
3. Детальные контракты ключевых методов
4. Единый формат ошибок (`4xx / 5xx`)
5. Синтетические примеры запросов и ответов

</details>

---

## 1. Общая информация и соглашения

- **Назначение:** Внутренний и публичный REST API веб-приложения цветочного магазина «Ромашка».
- **Реализуемые требования:** `FR-01`–`FR-14`, `NFR-01`–`NFR-06`.
- **Владелец / сервис:** `romashka-backend` (`Python 3.12 + FastAPI + SQLAlchemy 2.0`).
- **Base URL:** `/api/v1` (локально `http://127.0.0.1:8000/api/v1`, в Vercel — `https://<project>.vercel.app/api/v1`).
- **Authorization:** `Bearer <JWT_ACCESS_TOKEN>` (алгоритм `HS256`, TTL 24 ч). Для публичных эндпоинтов заголовок опционален (если передан валидный токен — используется контекст пользователя).
- **Формат данных:** JSON (`Content-Type: application/json; charset=utf-8`), даты и время — ISO 8601 UTC (`2026-12-29T12:00:00Z`), денежные суммы — строки/числа с 2 знаками после запятой (`RUB`).
- **Идемпотентность:** `POST /api/v1/orders` поддерживает опциональный заголовок `Idempotency-Key` (защита от повторного создания заказа при двойном клике) `[Предложение]`; операции `favorites` и `notifications/read` идемпотентны по природе.

---

## 2. Реестр эндпоинтов по доменам

| Домен | Метод и путь | Роли | Требования | Назначение |
| :--- | :--- | :--- | :--- | :--- |
| **Health** | `GET /api/v1/health` | `guest+` | `NFR-05` | Проверка доступности API и подключения к БД |
| **Home** | `GET /api/v1/home` | `guest+` | `FR-01`, `FR-12`, `NFR-05` | Агрегированные данные главной страницы (`featured`, `promos`, `store`) за 1 запрос с CDN-кешем `s-maxage=60` для `guest` |
| **Auth** | `POST /api/v1/auth/register` | `guest` | `FR-03`, `FR-04` | Регистрация нового `customer` |
| **Auth** | `POST /api/v1/auth/login` | `guest` | `FR-03` | Вход по `email + password` → JWT |
| **Auth** | `GET /api/v1/auth/me` | `customer+` | `FR-04` | Текущий пользователь и его роль |
| **Auth** | `POST /api/v1/auth/password-reset/request` | `guest` | `FR-03` | Запрос 6-значного кода восстановления (симулятор) |
| **Auth** | `POST /api/v1/auth/password-reset/confirm` | `guest` | `FR-03` | Подтверждение кода (лимит 3 попытки) и смена пароля |
| **Store** | `GET /api/v1/store` | `guest+` | `FR-01`, `FR-12` | Контакты, график, реквизиты, рейтинг магазина |
| **Catalog** | `GET /api/v1/products` | `guest+` | `FR-01` | Публичный каталог с фильтрами, поиском, сортировкой |
| **Catalog** | `GET /api/v1/products/{product_id}` | `guest+` | `FR-01` | Детальная карточка товара |
| **Builder** | `GET /api/v1/builder/components` | `guest+` | `FR-02` | Доступные цветы, обёртки и аксессуары с остатками |
| **Builder** | `POST /api/v1/builder/price` | `guest+` | `FR-02` | Валидация остатков и расчёт цены авторского букета |
| **Promos** | `GET /api/v1/promos` | `guest+` | `FR-12` | Список опубликованных новостей и акций |
| **Reviews** | `GET /api/v1/reviews` | `guest+` | `FR-09` | Публичные отзывы и средний рейтинг |
| **Reviews** | `POST /api/v1/reviews` | `customer+` | `FR-09` | Создать отзыв по завершённому заказу |
| **Reviews** | `DELETE /api/v1/reviews/{review_id}` | `customer+` | `FR-09` | Удалить свой отзыв в течение 12 часов |
| **Orders** | `POST /api/v1/orders` | `guest+` | `FR-05`, `NFR-04` | Создать заказ с атомарным списанием остатков |
| **Orders** | `GET /api/v1/orders/{order_id}` | `guest*`/`customer+` | `FR-05`, `FR-08` | Детали заказа (гость — по `guest_token`, владелец/сотрудник — по JWT) |
| **Orders** | `POST /api/v1/orders/{order_id}/pay` | `guest*`/`customer+` | `FR-06` | Симулятор оплаты (предоплата ≥ 30% / полная) + чек |
| **Orders** | `POST /api/v1/orders/{order_id}/cancel` | `guest*`/`customer+` | `FR-07` | Отмена заказа покупателем (или гостем по `guest_token`) с расчётом возврата/удержания |
| **Profile** | `GET /api/v1/account/profile` | `customer+` | `FR-08` | Просмотр профиля (`номер`, `дата регистрации`, контакты) |
| **Profile** | `PATCH /api/v1/account/profile` | `customer+` | `FR-08` | Редактирование `first_name`, `last_name`, `phone`, `email` (проверка уникальности `email`, `409`) |
| **Profile** | `POST /api/v1/account/change-password` | `customer+` | `FR-08` | Смена пароля с проверкой текущего |
| **Profile** | `DELETE /api/v1/account/profile` | `customer+` | `FR-08` | Удаление аккаунта (запрет при активных заказах) |
| **Profile** | `GET /api/v1/account/orders` | `customer+` | `FR-08` | История заказов пользователя с фильтрами |
| **Favorites** | `GET /api/v1/account/favorites` | `customer+` | `FR-08` | Список избранных товаров |
| **Favorites** | `POST /api/v1/account/favorites/{product_id}` | `customer+` | `FR-08` | Добавить в избранное |
| **Favorites** | `DELETE /api/v1/account/favorites/{product_id}` | `customer+` | `FR-08` | Убрать из избранного |
| **Complaints** | `GET /api/v1/account/complaints` | `customer+` | `FR-09` | История жалоб покупателя |
| **Complaints** | `POST /api/v1/account/complaints` | `customer+` | `FR-09` | Подать жалобу на товар или сотрудника |
| **Notifications** | `GET /api/v1/notifications` | `customer+` | `FR-14` | Список уведомлений (новые сверху) + счётчик непрочитанных |
| **Notifications** | `POST /api/v1/notifications/{id}/read` | `customer+` | `FR-14` | Отметить уведомление прочитанным |
| **Notifications** | `POST /api/v1/notifications/read-all` | `customer+` | `FR-14` | Отметить все прочитанными |
| **Notifications** | `GET / PATCH /api/v1/notifications/preferences` | `customer+` | `FR-14` | Настройки типов уведомлений |
| **Florist** | `GET /api/v1/florist/orders` | `florist`, `manager` | `FR-07` | Очередь всех заказов (по умолчанию `created_at ASC`) |
| **Florist** | `POST /api/v1/florist/orders/{order_id}/status` | `florist`, `manager` | `FR-07` | Смена статуса заказа (или отмена с причиной) |
| **Florist** | `GET / POST /api/v1/florist/products` | `florist`, `manager` | `FR-10` | Список всех товаров (`draft/published/deleted`), создание |
| **Florist** | `PATCH / DELETE /api/v1/florist/products/{id}` | `florist`, `manager` | `FR-10` | Редактирование, мягкое удаление |
| **Florist** | `POST /api/v1/florist/products/{id}/restore` | `florist`, `manager` | `FR-10` | Восстановление мягко удалённого товара |
| **Florist** | `GET /api/v1/florist/stock` | `florist`, `manager` | `FR-11` | Список остатков (`stock_qty ASC`), пометка `is_low_stock` (`≤ 3`) |
| **Florist** | `GET / POST /api/v1/florist/restock-requests` | `florist`, `manager` | `FR-11` | Список и создание заявок на пополнение |
| **Manager** | `POST /api/v1/manager/restock-requests/{id}/decision` | `manager` | `FR-11` | Согласовать (`approved`), вернуть (`needs_revision`), отклонить (`rejected`) |
| **Manager** | `GET / POST / PATCH / DELETE /api/v1/manager/promos[/{id}]` | `manager` | `FR-12` | Управление новостями и акциями |
| **Manager** | `POST /api/v1/manager/promos/{id}/restore` | `manager` | `FR-12` | Восстановление удалённой акции |
| **Manager** | `PUT /api/v1/manager/store` | `manager` | `FR-12` | Обновление контактов и реквизитов магазина |
| **Manager** | `GET / PATCH /api/v1/manager/complaints[/{id}]` | `manager` | `FR-12` | Просмотр и обработка жалоб (`in_progress` / `resolved`) |
| **Manager** | `GET /api/v1/manager/reports/stock` | `manager` | `FR-13` | Онлайн-отчёт «Остатки» (`?format=json\|xlsx`) |
| **Manager** | `GET /api/v1/manager/reports/finance` | `manager` | `FR-13` | Онлайн-отчёт «Финансы» (`?date_from=&date_to=&format=json\|xlsx`) |

---

## 3. Детальные контракты ключевых методов

### 3.1 `POST /api/v1/orders` (`FR-05`, `NFR-04`)

#### Входные параметры

| № | name | param_type | required | type | description |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `Idempotency-Key` | `header` | | `string` | Опциональный ключ идемпотентности (до 64 символов) |
| 2 | `customer_name` | `body` | `+` | `string` | Имя заказчика (`2..100` символов) |
| 3 | `customer_phone` | `body` | `+` | `string` | Телефон заказчика (`7..25` символов) |
| 4 | `customer_email` | `body` | | `string` | Email (опционально) |
| 5 | `delivery_type` | `body` | `+` | `string` | `Enum: "pickup" "delivery"` |
| 6 | `delivery_address` | `body` | | `string` | Обязательно при `delivery_type = "delivery"` (`5..300` символов) |
| 7 | `desired_at` | `body` | `+` | `string` | Желаемые дата и время готовности (ISO 8601) |
| 8 | `payment_option` | `body` | `+` | `string` | `Enum: "prepayment" "full"` |
| 9 | `comment` | `body` | | `string` | Комментарий к заказу (до 500 символов) |
| 10 | `items` | `body` | `+` | `array` | Непустой список позиций заказа (готовые товары и/или авторские букеты) |
| 10.1 | `items[].item_type` | `body` | `+` | `string` | `Enum: "product" "custom_bouquet"` |
| 10.2 | `items[].product_id` | `body` | | `integer` | Обязательно при `item_type = "product"` |
| 10.3 | `items[].quantity` | `body` | `+` | `integer` | Количество (`>= 1`) |
| 10.4 | `items[].custom_bouquet` | `body` | | `object` | Обязательно при `item_type = "custom_bouquet"` (`flowers[]`, `wrap_product_id`, `accessories[]`, `gift_note`) |

#### Выходные параметры (`201 Created`)

| № | name | param_type | required | type | description |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `id` | `body` | `+` | `integer` | Идентификатор заказа |
| 2 | `order_number` | `body` | `+` | `string` | Номер заказа (`ROM-YYYYMMDD-NNNN`) |
| 3 | `status` | `body` | `+` | `string` | `Enum: "new" "in_progress" "ready" "completed" "cancelled"` |
| 4 | `payment_status` | `body` | `+` | `string` | `Enum: "unpaid" "prepaid" "paid" "refunded" "partially_retained"` |
| 5 | `subtotal_amount` | `body` | `+` | `number` | Сумма товаров (`RUB`) |
| 6 | `delivery_fee` | `body` | `+` | `number` | Стоимость доставки (`0` или `500`) |
| 7 | `total_amount` | `body` | `+` | `number` | Итого к оплате (`subtotal_amount + delivery_fee`) |
| 8 | `min_prepayment_amount` | `body` | `+` | `number` | Минимальная предоплата (`30%` от `total_amount`, округление до 2 знаков) |
| 9 | `guest_token` | `body` | | `string` | Токен доступа гостя к просмотру/оплате заказа (возвращается для гостевых заказов) |

### 3.2 `POST /api/v1/orders/{order_id}/pay` (`FR-06`)

| № | name | param_type | required | type | description |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `amount` | `body` | `+` | `number` | Сумма платежа (`>= min_prepayment_amount` при `prepayment`, равна остатку к оплате при `full`) |
| 2 | `method` | `body` | `+` | `string` | `Enum: "card" "sbp" "sberpay" "tpay"` |
| 3 | `simulate_outcome` | `body` | | `string` | `Enum: "success" "fail"`, по умолчанию `"success"` |
| 4 | `guest_token` | `body` | | `string` | Обязательно при оплате гостевого заказа без JWT |

### 3.3 `POST /api/v1/florist/orders/{order_id}/status` (`FR-07`)

| № | name | param_type | required | type | description |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `status` | `body` | `+` | `string` | Целевой статус: `Enum: "in_progress" "ready" "completed" "cancelled"` |
| 2 | `comment` | `body` | | `string` | Обязателен при `status = "cancelled"` (`3..500` символов) |

### 3.4 `POST /api/v1/manager/restock-requests/{request_id}/decision` (`FR-11`)

| № | name | param_type | required | type | description |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `decision` | `body` | `+` | `string` | `Enum: "approved" "needs_revision" "rejected"` |
| 2 | `comment` | `body` | | `string` | Обязателен при `needs_revision` и `rejected` (`3..500` символов) |

---

## 4. Единый формат ошибок (`4xx / 5xx`)

Все ошибки API возвращаются в унифицированном JSON-формате:
```json
{
  "detail": "Человекочитаемое сообщение на русском языке",
  "error_code": "INSUFFICIENT_STOCK"
}
```

| HTTP-код | Примеры `error_code` | Условие возникновения |
| :--- | :--- | :--- |
| `400` | `INVALID_CREDENTIALS`, `WRONG_CURRENT_PASSWORD`, `PAYMENT_FAILED` | Ошибка бизнес-условия или неверный текущий пароль / отказ оплаты |
| `401` | `UNAUTHORIZED` | Отсутствует или истёк JWT / неверный `guest_token` |
| `403` | `FORBIDDEN`, `REVIEW_DELETE_WINDOW_EXPIRED` | Недостаточно прав роли или истёк срок удаления отзыва (12 ч) |
| `404` | `NOT_FOUND`, `PRODUCT_UNAVAILABLE` | Сущность не найдена или товар удалён |
| `409` | `EMAIL_ALREADY_EXISTS`, `DUPLICATE_PRODUCT`, `INSUFFICIENT_STOCK`, `INVALID_STATUS_TRANSITION`, `ACTIVE_ORDERS_EXIST`, `REVIEW_ALREADY_EXISTS` | Нарушение уникальности, нехватка остатков, запрещённый переход статуса или запрет удаления аккаунта |
| `422` | `VALIDATION_ERROR` | Невалидный формат полей (email, длина пароля, ИНН/КПП/БИК/ОГРН, сумма < 30%) |
| `429` | `RESET_RATE_LIMITED` | Превышен лимит попыток восстановления пароля (3 попытки / задержка) |
| `500` | `INTERNAL_ERROR` | Непредвиденная ошибка сервера (без утечки stack trace наружу) |

---

## 5. Синтетические примеры запросов и ответов

**Пример создания заказа (`POST /api/v1/orders`):**
```bash
curl -X POST "https://romashka.example.test/api/v1/orders" \
  -H "Content-Type: application/json" \
  -d '{
    "customer_name": "Анна Тестовая",
    "customer_phone": "+7 (900) 000-00-00",
    "customer_email": "customer@example.com",
    "delivery_type": "delivery",
    "delivery_address": "г. Москва, ул. Цветочная, д. 1, кв. 10",
    "desired_at": "2026-12-30T15:00:00Z",
    "payment_option": "prepayment",
    "comment": "Позвонить за 15 минут",
    "items": [
      { "item_type": "product", "product_id": 1, "quantity": 1 }
    ]
  }'
```

**Пример ответа (`201 Created`):**
```json
{
  "id": 101,
  "order_number": "ROM-20261229-0101",
  "status": "new",
  "payment_status": "unpaid",
  "subtotal_amount": 3500.00,
  "delivery_fee": 500.00,
  "total_amount": 4000.00,
  "min_prepayment_amount": 1200.00,
  "paid_amount": 0.00,
  "refund_amount": 0.00,
  "retained_amount": 0.00,
  "guest_token": "sample-guest-token-placeholder"
}
```
