# `GET /api/v1/account/orders`

> **Правило разбиения:** 1 документ = 1 метод API. Реализация: `backend/app/routers/catalog_orders.py::list_my_orders`.

- **Метки:** `service=romashka-api`, `method=GET`, `type=method`, `auth=identity`

<details>
<summary>История изменений</summary>

| Дата | Описание изменений |
| :--- | :--- |
| 2026-12-30 | `[Разработка описания]` Актуализация спецификации по стандарту раздельных документов харнесса SDD |

</details>

<details>
<summary>Оглавление</summary>

1. Общая информация
2. Описание
   - 2.1. Параметры запроса
   - 2.2. Параметры ответа
   - 2.3. Примеры запросов и ответов
   - 2.4. Описание ошибок API
3. Логика работы метода
   - 3.1. Авторизация
   - 3.2. Валидация входных параметров
   - 3.3. Логика работы

</details>

---

## 1. Общая информация

> [!NOTE]
> **Назначение метода:** `[Факт]` Получение истории заказов текущего авторизованного пользователя (`user_id == current_user.id`), отсортированной от новых к старым (`created_at DESC`), с опциональной фильтрацией по статусу и регистронезависимым поиском по номеру заказа или названиям позиций.
> - **Реализуемые требования:** `FR-08`, `FR-04`
> - **Сервис-владелец:** `romashka-api` (`FastAPI`)
> - **URL:** `test`: `http://127.0.0.1:8000/api/v1/account/orders` | `prod`: `https://romashka-shop.vercel.app/api/v1/account/orders`
> - **Идемпотентность / кэширование / таймауты:** `[Факт]` Метод безопасный и идемпотентный (`GET`); заголовок `Cache-Control` не устанавливается; прикладные ретраи и отдельные таймауты в коде не заданы (целевой отклик по `NFR-05` — до 2 секунд).

---

## 2. Описание

### 2.1. Параметры запроса

| № | name | param type | required | nullable | type | description |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `Authorization` | `header` | `+` | | `string` | Обязательный JWT-токен `Bearer <token>` (HS256) авторизованного пользователя (`customer`, `florist`, `manager`) |
| 2 | `status` | `query` | | `+` | `string` | Опциональный фильтр по точному значению статуса заказа (`new`, `in_progress`, `ready`, `completed`, `cancelled`) |
| 3 | `q` | `query` | | `+` | `string` | Опциональная строка поиска (регистронезависимое вхождение после `strip()` в `order_number` или `items[].title_snapshot`) |

### 2.2. Параметры ответа

Тело ответа — JSON-массив объектов `OrderOut` (допускается пустой массив `[]`). Поле `guest_token` у каждого элемента всегда `null` (`include_guest_token = false`) `[Факт]`.

| № | name | type | required | nullable | description |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `[].id` | `integer` | `+` | | Идентификатор заказа |
| 2 | `[].order_number` | `string` | `+` | | Номер заказа (`ROM-YYYYMMDD-<HEX>`) |
| 3 | `[].user_id` | `integer` | `+` | | Идентификатор текущего пользователя |
| 4 | `[].guest_token` | `string` | | `+` | Всегда `null` |
| 5 | `[].customer_name` | `string` | `+` | | Имя покупателя |
| 6 | `[].customer_phone` | `string` | `+` | | Телефон покупателя |
| 7 | `[].customer_email` | `string` | | `+` | Email покупателя |
| 8 | `[].delivery_type` | `string` | `+` | | Способ получения (`"pickup"` / `"delivery"`) |
| 9 | `[].delivery_address` | `string` | | `+` | Адрес доставки |
| 10 | `[].desired_at` | `string` | `+` | | Желаемые дата и время (ISO 8601 UTC) |
| 11 | `[].comment` | `string` | | `+` | Комментарий к заказу |
| 12 | `[].status` | `string` | `+` | | Статус заказа (`new`, `in_progress`, `ready`, `completed`, `cancelled`) |
| 13 | `[].payment_option` | `string` | `+` | | Вариант оплаты (`prepayment`, `full`) |
| 14 | `[].payment_status` | `string` | `+` | | Статус оплаты (`unpaid`, `prepaid`, `paid`, `refunded`, `partially_retained`) |
| 15 | `[].subtotal_amount` | `number` | `+` | | Сумма позиций (`RUB`) |
| 16 | `[].delivery_fee` | `number` | `+` | | Стоимость доставки (`RUB`) |
| 17 | `[].total_amount` | `number` | `+` | | Итого к оплате (`RUB`) |
| 18 | `[].min_prepayment_amount` | `number` | `+` | | Минимальная предоплата (`RUB`) |
| 19 | `[].paid_amount` | `number` | `+` | | Оплаченная сумма (`RUB`) |
| 20 | `[].refund_amount` | `number` | `+` | | Сумма возврата (`RUB`) |
| 21 | `[].retained_amount` | `number` | `+` | | Удержанная сумма (`RUB`) |
| 22 | `[].cancel_reason` | `string` | | `+` | Причина отмены |
| 23 | `[].has_review` | `boolean` | `+` | | Наличие отзыва по заказу в `romashka.reviews` |
| 24 | `[].created_at` | `string` | `+` | | Дата и время создания (ISO 8601 UTC) |
| 25 | `[].updated_at` | `string` | `+` | | Дата и время обновления (ISO 8601 UTC) |
| 26 | `[].items` | `array` | `+` | | Массив снимков позиций `OrderItemOut[]` |
| 27 | `[].events` | `array` | `+` | | Массив событий по заказу `OrderEventOut[]` |
| 28 | `[].payments` | `array` | `+` | | Массив платежей и возвратов `PaymentOut[]` |

### 2.3. Примеры запросов и ответов

**Запрос (`curl`):**
```bash
curl -X GET "http://127.0.0.1:8000/api/v1/account/orders?status=completed&q=полевое" \
  -H "Authorization: Bearer <SYNTHETIC_JWT_TOKEN>"
```

**Положительный ответ (`200 OK`):**
```json
[
  {
    "id": 105,
    "order_number": "ROM-20261229-D4E5F6",
    "user_id": 12,
    "guest_token": null,
    "customer_name": "Анна Тестовая",
    "customer_phone": "+7 (999) 123-45-67",
    "customer_email": "customer@example.com",
    "delivery_type": "pickup",
    "delivery_address": null,
    "desired_at": "2026-12-29T18:00:00Z",
    "comment": null,
    "status": "completed",
    "payment_option": "full",
    "payment_status": "paid",
    "subtotal_amount": 2790.0,
    "delivery_fee": 0.0,
    "total_amount": 2790.0,
    "min_prepayment_amount": 837.0,
    "paid_amount": 2790.0,
    "refund_amount": 0.0,
    "retained_amount": 0.0,
    "cancel_reason": null,
    "has_review": true,
    "created_at": "2026-12-29T11:00:00Z",
    "updated_at": "2026-12-29T18:10:00Z",
    "items": [
      {
        "id": 210,
        "item_type": "product",
        "product_id": 1,
        "title_snapshot": "Полевое утро",
        "image_snapshot": "/images/bouquet-chamomile.jpg",
        "unit_price": 2790.0,
        "quantity": 1,
        "line_total": 2790.0,
        "custom_config": null
      }
    ],
    "events": [
      {
        "id": 310,
        "actor_role": "customer",
        "from_status": null,
        "to_status": "new",
        "note": "Заказ оформлен и ожидает оплаты/подтверждения",
        "created_at": "2026-12-29T11:00:00Z"
      }
    ],
    "payments": [
      {
        "id": 410,
        "amount": 2790.0,
        "method": "card",
        "status": "paid",
        "receipt_number": "CHK-20261229-0105-B2C3",
        "note": "Оплата через платёжный симулятор (реквизиты карты не сохраняются)",
        "created_at": "2026-12-29T11:02:00Z"
      }
    ]
  }
]
```

### 2.4. Описание ошибок API

Модель ошибок сервиса (`FastAPI`): `{"detail": "<сообщение>", "error_code": "<код>"}` `[Факт]`.

| № | http-код | описание | логирование | пример |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `401` | Unauthorized (отсутствует JWT, токен недействителен/истёк либо учётная запись неактивна) | Стандартный лог доступа ASGI `[Факт]` | См. `Пример 1. Требуется авторизация` ниже |
| 2 | `500` | Internal Server Error | Логируется платформой ASGI / uvicorn `[Факт]` | См. `Пример 2. Внутренняя ошибка сервиса` ниже |

<details>
<summary>Пример 1. Требуется авторизация (401 Unauthorized)</summary>

```json
{
  "detail": "Требуется авторизация",
  "error_code": "UNAUTHORIZED"
}
```

</details>

<details>
<summary>Пример 2. Внутренняя ошибка сервиса (500 Internal Server Error)</summary>

```json
{
  "detail": "Внутренняя ошибка сервиса",
  "error_code": "INTERNAL_ERROR"
}
```

</details>

---

## 3. Логика работы метода

### 3.1. Авторизация

Применяется обязательная JWT-аутентификация (`HS256`, зависимость `get_current_user`; доступно всем активным ролям `customer`, `florist`, `manager`) `[Факт]`:

1. Проверить наличие заголовка `Authorization` со схемой `Bearer <token>`:
   1.1. если заголовок отсутствует или токен пуст, то сформировать ответ с кодом **401** (`Пример 1. Требуется авторизация`);
   1.2. иначе декодировать JWT с использованием `jwt_secret` и алгоритма `HS256` и перейти к шагу **2**.
2. Проверить валидность декодированного JWT и наличие claim `sub`:
   2.1. если подпись невалидна, срок действия истёк или `sub` отсутствует, то сформировать ответ с кодом **401** (`Пример 1. Требуется авторизация`);
   2.2. иначе перейти к шагу **3**.
3. Найти запись в `romashka.users` такую,
   3.1. что:
      3.1.1. `romashka.users.id == int(sub)`
      3.1.2. `romashka.users.is_active == true`
   3.2. если запись найдена, то сохранить её в локальную переменную `ТЕКУЩИЙ_ПОЛЬЗОВАТЕЛЬ` *(одиночное значение)* и перейти к разделу **3.2. Валидация входных параметров**;
   3.3. иначе сформировать ответ с кодом **401** (`Пример 1. Требуется авторизация`).

### 3.2. Валидация входных параметров

1. Принять опциональные строковые query-параметры `status` и `q` по схеме раздела **2.1. Параметры запроса** (строгая проверка enum для `status` на уровне FastAPI не выполняется — неизвестное значение вернёт пустой список `[]` `[Факт]`) и перейти к разделу **3.3. Логика работы**.

#### 3.2.2. Дополнительная валидация

`[Отсутствует]`

### 3.3. Логика работы

1. Найти записи в `romashka.orders` (с предзагрузкой `romashka.order_items`, `romashka.order_events`, `romashka.payments`) такие,
   1.1. что:
      1.1.1. `romashka.orders.user_id == ТЕКУЩИЙ_ПОЛЬЗОВАТЕЛЬ.id`
      1.1.2. дополнительно, если `query.status` задан и не пустая строка: `romashka.orders.status == query.status`
   1.2. отсортировать найденные записи по убыванию `romashka.orders.created_at`, сохранить в локальную переменную `ЗАКАЗЫ[]` *(массив)* и перейти к шагу **2**.
2. Проверить наличие поискового параметра `query.q`:
   2.1. если `query.q != null` и `query.q.strip() != ""`, то отфильтровать `ЗАКАЗЫ[]`, оставив заказы, у которых `query.q.strip().lower()` входит в `order_number.lower()` или в `title_snapshot.lower()` хотя бы одной позиции `items[]`, и перейти к шагу **3**;
   2.2. иначе перейти к шагу **3**.
3. Сформировать ответ с кодом **200**:
   <details>
   <summary>Маппинг параметров ответа</summary>

   | № | name | value |
   | :--- | :--- | :--- |
   | 1 | `OrderOut[]` | Массив `ЗАКАЗЫ[]`, сериализованный функцией `serialize_order` с `include_guest_token = false` и вычислением `has_review` по `romashka.reviews` для каждого заказа |

   </details>
