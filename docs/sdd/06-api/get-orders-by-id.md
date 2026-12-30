# `GET /api/v1/orders/{order_id}`

> **Правило разбиения:** 1 документ = 1 метод API. Реализация: `backend/app/routers/catalog_orders.py::get_order_detail`.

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
> **Назначение метода:** `[Факт]` Получение полной детализации заказа (реквизиты, финансовые суммы, позиции с составом авторских букетов, журнал переходов статусов и платежи/чеки) для владельца заказа, сотрудника (`florist` / `manager`) либо гостя по секретному `guest_token`.
> - **Реализуемые требования:** `FR-05`, `FR-08`, `FR-04`
> - **Сервис-владелец:** `romashka-api` (`FastAPI`)
> - **URL:** `test`: `http://127.0.0.1:8000/api/v1/orders/{order_id}` | `prod`: `https://romashka-shop.vercel.app/api/v1/orders/{order_id}`
> - **Идемпотентность / кэширование / таймауты:** `[Факт]` Метод безопасный и идемпотентный (`GET`); заголовок `Cache-Control` не устанавливается; прикладные ретраи и отдельные таймауты в коде не заданы (целевой отклик по `NFR-05` — до 2 секунд).

---

## 2. Описание

### 2.1. Параметры запроса

| № | name | param type | required | nullable | type | description |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `Authorization` | `header` | | `+` | `string` | Опциональный JWT-токен `Bearer <token>` (HS256) владельца заказа или сотрудника (`florist`, `manager`) |
| 2 | `order_id` | `path` | `+` | | `integer` | Идентификатор заказа |
| 3 | `guest_token` | `query` | | `+` | `string` | Секретный токен гостевого заказа (требуется при отсутствии JWT владельца/сотрудника) |

### 2.2. Параметры ответа

| № | name | type | required | nullable | description |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `id` | `integer` | `+` | | Идентификатор заказа |
| 2 | `order_number` | `string` | `+` | | Номер заказа (`ROM-YYYYMMDD-<HEX>`) |
| 3 | `user_id` | `integer` | | `+` | Идентификатор покупателя (`null` для гостевого заказа) |
| 4 | `guest_token` | `string` | | `+` | Токен гостя: возвращается только если в запросе был передан непустой `guest_token`, иначе `null` |
| 5 | `customer_name` | `string` | `+` | | Имя покупателя |
| 6 | `customer_phone` | `string` | `+` | | Телефон покупателя |
| 7 | `customer_email` | `string` | | `+` | Email покупателя |
| 8 | `delivery_type` | `string` | `+` | | Способ получения (`Enum: "pickup", "delivery"`) |
| 9 | `delivery_address` | `string` | | `+` | Адрес доставки |
| 10 | `desired_at` | `string` | `+` | | Желаемые дата и время (ISO 8601 UTC) |
| 11 | `comment` | `string` | | `+` | Комментарий к заказу |
| 12 | `status` | `string` | `+` | | Статус заказа (`Enum: "new", "in_progress", "ready", "completed", "cancelled"`) |
| 13 | `payment_option` | `string` | `+` | | Вариант оплаты (`Enum: "prepayment", "full"`) |
| 14 | `payment_status` | `string` | `+` | | Статус оплаты (`Enum: "unpaid", "prepaid", "paid", "refunded", "partially_retained"`) |
| 15 | `subtotal_amount` | `number` | `+` | | Сумма товаров без доставки (`RUB`) |
| 16 | `delivery_fee` | `number` | `+` | | Стоимость доставки (`RUB`) |
| 17 | `total_amount` | `number` | `+` | | Итого к оплате (`RUB`) |
| 18 | `min_prepayment_amount` | `number` | `+` | | Минимальная предоплата (`RUB`) |
| 19 | `paid_amount` | `number` | `+` | | Оплаченная сумма (`RUB`) |
| 20 | `refund_amount` | `number` | `+` | | Сумма возврата (`RUB`) |
| 21 | `retained_amount` | `number` | `+` | | Удержанная сумма предоплаты (`RUB`) |
| 22 | `cancel_reason` | `string` | | `+` | Причина отмены |
| 23 | `has_review` | `boolean` | `+` | | Признак наличия отзыва по заказу в `romashka.reviews` |
| 24 | `created_at` | `string` | `+` | | Дата и время создания (ISO 8601 UTC) |
| 25 | `updated_at` | `string` | `+` | | Дата и время обновления (ISO 8601 UTC) |
| 26 | `items` | `array` | `+` | | Позиции заказа (`OrderItemOut[]`) |
| 26.1 | `items[].id` | `integer` | `+` | | Идентификатор позиции |
| 26.2 | `items[].item_type` | `string` | `+` | | `"product"` или `"custom_bouquet"` |
| 26.3 | `items[].product_id` | `integer` | | `+` | Идентификатор товара (`null` для авторского букета) |
| 26.4 | `items[].title_snapshot` | `string` | `+` | | Снимок названия товара/букета |
| 26.5 | `items[].image_snapshot` | `string` | | `+` | URL изображения |
| 26.6 | `items[].unit_price` | `number` | `+` | | Цена единицы (`RUB`) |
| 26.7 | `items[].quantity` | `integer` | `+` | | Количество |
| 26.8 | `items[].line_total` | `number` | `+` | | Сумма позиции (`RUB`) |
| 26.9 | `items[].custom_config` | `object` | | `+` | Десериализованная конфигурация авторского букета или `null` |
| 27 | `events` | `array` | `+` | | История событий по заказу (`OrderEventOut[]`, по возрастанию `created_at`) |
| 27.1 | `events[].id` | `integer` | `+` | | Идентификатор события |
| 27.2 | `events[].actor_role` | `string` | `+` | | Роль инициатора (`guest`, `customer`, `florist`, `manager`) |
| 27.3 | `events[].from_status` | `string` | | `+` | Предыдущий статус (`null` при создании) |
| 27.4 | `events[].to_status` | `string` | `+` | | Новый статус |
| 27.5 | `events[].note` | `string` | | `+` | Комментарий к событию |
| 27.6 | `events[].created_at` | `string` | `+` | | Время события (ISO 8601 UTC) |
| 28 | `payments` | `array` | `+` | | История платежей и возвратов (`PaymentOut[]`, по возрастанию `created_at`) |
| 28.1 | `payments[].id` | `integer` | `+` | | Идентификатор платежа |
| 28.2 | `payments[].amount` | `number` | `+` | | Сумма операции (`RUB`) |
| 28.3 | `payments[].method` | `string` | `+` | | Способ оплаты (`card`, `sbp`, `sberpay`, `tpay`) |
| 28.4 | `payments[].status` | `string` | `+` | | Статус (`paid`, `failed`, `refunded`) |
| 28.5 | `payments[].receipt_number` | `string` | | `+` | Номер чека (`CHK-...` / `RFD-...`) или `null` при `failed` |
| 28.6 | `payments[].note` | `string` | | `+` | Примечание к платежу |
| 28.7 | `payments[].created_at` | `string` | `+` | | Время операции (ISO 8601 UTC) |

### 2.3. Примеры запросов и ответов

**Запрос (`curl`, гость по `guest_token`):**
```bash
curl -X GET "http://127.0.0.1:8000/api/v1/orders/101?guest_token=guest-token-example-0001"
```

**Запрос (`curl`, авторизованный владелец или сотрудник):**
```bash
curl -X GET "http://127.0.0.1:8000/api/v1/orders/101" \
  -H "Authorization: Bearer <SYNTHETIC_JWT_TOKEN>"
```

**Положительный ответ (`200 OK`):**
```json
{
  "id": 101,
  "order_number": "ROM-20261230-A1B2C3",
  "user_id": null,
  "guest_token": "guest-token-example-0001",
  "customer_name": "Анна Тестовая",
  "customer_phone": "+7 (900) 000-00-00",
  "customer_email": "customer@example.com",
  "delivery_type": "delivery",
  "delivery_address": "г. Москва, ул. Цветочная, д. 1, кв. 10",
  "desired_at": "2026-12-30T16:00:00Z",
  "comment": "Позвонить за 15 минут",
  "status": "new",
  "payment_option": "prepayment",
  "payment_status": "prepaid",
  "subtotal_amount": 2790.0,
  "delivery_fee": 500.0,
  "total_amount": 3290.0,
  "min_prepayment_amount": 987.0,
  "paid_amount": 1000.0,
  "refund_amount": 0.0,
  "retained_amount": 0.0,
  "cancel_reason": null,
  "has_review": false,
  "created_at": "2026-12-30T12:00:00Z",
  "updated_at": "2026-12-30T12:05:00Z",
  "items": [
    {
      "id": 201,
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
      "id": 301,
      "actor_role": "guest",
      "from_status": null,
      "to_status": "new",
      "note": "Заказ оформлен и ожидает оплаты/подтверждения",
      "created_at": "2026-12-30T12:00:00Z"
    }
  ],
  "payments": [
    {
      "id": 401,
      "amount": 1000.0,
      "method": "sbp",
      "status": "paid",
      "receipt_number": "CHK-20261230-0101-A1B2",
      "note": "Оплата через платёжный симулятор (реквизиты карты не сохраняются)",
      "created_at": "2026-12-30T12:05:00Z"
    }
  ]
}
```

### 2.4. Описание ошибок API

Модель ошибок сервиса (`FastAPI`): `{"detail": "<сообщение>", "error_code": "<код>"}` `[Факт]`.

| № | http-код | описание | логирование | пример |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `401` | Unauthorized (передан недействительный/истёкший JWT или неактивный аккаунт) | Стандартный лог доступа ASGI `[Факт]` | См. `Пример 1. Ошибка авторизации` ниже |
| 2 | `403` | Forbidden (пользователь не владелец и не сотрудник, а `guest_token` отсутствует или не совпадает) | Стандартный лог доступа ASGI `[Факт]` | См. `Пример 2. Нет доступа к заказу` ниже |
| 3 | `404` | Not Found (заказ с указанным `order_id` не найден) | Стандартный лог доступа ASGI `[Факт]` | См. `Пример 3. Заказ не найден` ниже |
| 4 | `422` | Unprocessable Content (параметр `order_id` не является целым числом) | Стандартный лог доступа ASGI `[Факт]` | См. `Пример 4. Ошибка валидации параметров` ниже |
| 5 | `500` | Internal Server Error | Логируется платформой ASGI / uvicorn `[Факт]` | См. `Пример 5. Внутренняя ошибка сервиса` ниже |

<details>
<summary>Пример 1. Ошибка авторизации (401 Unauthorized)</summary>

```json
{
  "detail": "Недействительный или истёкший токен авторизации",
  "error_code": "UNAUTHORIZED"
}
```

</details>

<details>
<summary>Пример 2. Нет доступа к заказу (403 Forbidden)</summary>

```json
{
  "detail": "Нет доступа к этому заказу",
  "error_code": "FORBIDDEN"
}
```

</details>

<details>
<summary>Пример 3. Заказ не найден (404 Not Found)</summary>

```json
{
  "detail": "Заказ не найден",
  "error_code": "NOT_FOUND"
}
```

</details>

<details>
<summary>Пример 4. Ошибка валидации параметров (422 Unprocessable Content)</summary>

```json
{
  "detail": "path.order_id: Input should be a valid integer, unable to parse string as an integer",
  "error_code": "VALIDATION_ERROR"
}
```

</details>

<details>
<summary>Пример 5. Внутренняя ошибка сервиса (500 Internal Server Error)</summary>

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

Применяется двухэтапная схема: опциональная JWT-аутентификация (`HS256`, `get_optional_user`) и проверка прав доступа к конкретному заказу (`_authorize_order_access`) в разделе **3.3** `[Факт]`:

1. Проверить наличие заголовка `Authorization` со схемой `Bearer <token>`:
   1.1. если заголовок отсутствует или токен пуст, то присвоить `ТЕКУЩИЙ_ПОЛЬЗОВАТЕЛЬ = null` *(одиночное значение)* и перейти к разделу **3.2. Валидация входных параметров**;
   1.2. иначе декодировать JWT с `jwt_secret` и `HS256` и перейти к шагу **2**.
2. Проверить валидность JWT, наличие `sub` и существование активной записи в `romashka.users` (`id == int(sub)` и `is_active == true`):
   2.1. если проверка пройдена, то сохранить запись в `ТЕКУЩИЙ_ПОЛЬЗОВАТЕЛЬ` *(одиночное значение)* и перейти к разделу **3.2. Валидация входных параметров**;
   2.2. иначе сформировать ответ с кодом **401** (`Пример 1. Ошибка авторизации`).

### 3.2. Валидация входных параметров

1. Проверить соответствие path-параметра `order_id` типу `integer` и query-параметра `guest_token` типу `string | null`:
   1.1. если параметры не прошли валидацию, то сформировать ответ с кодом **422** (`Пример 4. Ошибка валидации параметров`);
   1.2. иначе перейти к разделу **3.3. Логика работы**.

#### 3.2.2. Дополнительная валидация

`[Отсутствует]`

### 3.3. Логика работы

1. Найти запись в `romashka.orders` (с предзагрузкой связей `romashka.order_items`, `romashka.order_events`, `romashka.payments`) такую,
   1.1. что:
      1.1.1. `romashka.orders.id == path.order_id`
   1.2. если запись найдена, то сохранить её в локальную переменную `ЗАКАЗ` *(одиночное значение)* и перейти к шагу **2**;
   1.3. иначе сформировать ответ с кодом **404** (`Пример 3. Заказ не найден`).
2. Проверить право доступа к `ЗАКАЗ` (`_authorize_order_access`):
   2.1. что выполняется хотя бы одно условие:
      2.1.1. `ТЕКУЩИЙ_ПОЛЬЗОВАТЕЛЬ != null` и `ТЕКУЩИЙ_ПОЛЬЗОВАТЕЛЬ.role IN ("florist", "manager")`;
      2.1.2. `ТЕКУЩИЙ_ПОЛЬЗОВАТЕЛЬ != null` и `ЗАКАЗ.user_id == ТЕКУЩИЙ_ПОЛЬЗОВАТЕЛЬ.id`;
      2.1.3. `query.guest_token` задан, `ЗАКАЗ.guest_token` задан и константно-временное сравнение `secrets.compare_digest(query.guest_token, ЗАКАЗ.guest_token) == true`;
   2.2. если доступ разрешён, то перейти к шагу **3**;
   2.3. иначе сформировать ответ с кодом **403** (`Пример 2. Нет доступа к заказу`).
3. Проверить наличие отзыва по заказу в `romashka.reviews` (`order_id == ЗАКАЗ.id`), сохранить булев результат в `ЕСТЬ_ОТЗЫВ` *(одиночное значение)* и перейти к шагу **4**.
4. Сформировать ответ с кодом **200**:
   <details>
   <summary>Маппинг параметров ответа</summary>

   | № | name | value |
   | :--- | :--- | :--- |
   | 1 | `OrderOut` | Сериализация `ЗАКАЗ` функцией `serialize_order` с `has_review = ЕСТЬ_ОТЗЫВ` и `include_guest_token = bool(query.guest_token)` |

   </details>
