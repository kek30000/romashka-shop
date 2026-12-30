# `POST /api/v1/orders/{order_id}/cancel`

> **Правило разбиения:** 1 документ = 1 метод API. Реализация: `backend/app/routers/catalog_orders.py::cancel_order_by_customer`.

- **Метки:** `service=romashka-api`, `method=POST`, `type=method`, `auth=identity`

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
4. Схемы и диаграммы

</details>

---

## 1. Общая информация

> [!NOTE]
> **Назначение метода:** `[Факт]` Отмена заказа покупателем (или гостем по `guest_token`) до момента готовности (`status IN ("new", "in_progress")`) с автоматическим расчётом возврата/удержания предоплаты по `BR-04.2` / `FR-07`, возвратом складских остатков при отмене из `new`, фиксацией возвратного платежа `RFD-...` (при `refund_amount > 0`), записью в `order_events` и уведомлением сотрудников (`florist`, `manager`) и владельца заказа.
> - **Реализуемые требования:** `FR-07`, `FR-14`, `NFR-01`, `NFR-04`
> - **Сервис-владелец:** `romashka-api` (`FastAPI`)
> - **URL:** `test`: `http://127.0.0.1:8000/api/v1/orders/{order_id}/cancel` | `prod`: `https://romashka-shop.vercel.app/api/v1/orders/{order_id}/cancel`
> - **Идемпотентность / кэширование / таймауты:** `[Факт]` Метод не идемпотентен: повторный вызов для уже отменённого заказа возвращает `409 INVALID_STATUS_TRANSITION`. Заголовок `Cache-Control` не устанавливается; все изменения БД выполняются в одной транзакции SQLAlchemy; отдельные таймауты и авторетраи в коде не заданы (целевой отклик по `NFR-05` — до 2 секунд).

---

## 2. Описание

### 2.1. Параметры запроса

| № | name | param type | required | nullable | type | description |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `Authorization` | `header` | | `+` | `string` | Опциональный JWT-токен `Bearer <token>` (HS256) владельца заказа или сотрудника (`florist`, `manager`) |
| 2 | `order_id` | `path` | `+` | | `integer` | Идентификатор отменяемого заказа |
| 3 | `reason` | `body` | | `+` | `string` | Опциональная причина отмены (`max_length = 500`); если не передана или пустая строка — подставляется `"Отменено покупателем"` |
| 4 | `guest_token` | `body` | | `+` | `string` | Секретный токен гостевого заказа (обязателен при отмене гостевого заказа без JWT владельца/сотрудника) |

### 2.2. Параметры ответа

Возвращается обновлённый объект заказа `OrderOut` (`200 OK`).

| № | name | type | required | nullable | description |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `id` | `integer` | `+` | | Идентификатор заказа |
| 2 | `order_number` | `string` | `+` | | Номер заказа |
| 3 | `guest_token` | `string` | | `+` | Токен гостя (возвращается только при переданном непустом `body.guest_token`, иначе `null`) |
| 4 | `status` | `string` | `+` | | Обновлённый статус заказа (`"cancelled"`) |
| 5 | `payment_status` | `string` | `+` | | Итоговый статус оплаты: `"unpaid"` (не был оплачен), `"refunded"` (отмена из `new` при `paid_amount > 0`) или `"partially_retained"` (отмена из `in_progress` при `paid_amount > 0`) |
| 6 | `paid_amount` | `number` | `+` | | Ранее оплаченная сумма (`RUB`) |
| 7 | `refund_amount` | `number` | `+` | | Сумма автоматического возврата (`paid_amount` при отмене из `new`, иначе `0.0`) |
| 8 | `retained_amount` | `number` | `+` | | Сумма удержанной предоплаты (`paid_amount` при отмене из `in_progress`, иначе `0.0`) |
| 9 | `cancel_reason` | `string` | `+` | | Зафиксированная причина отмены |
| 10 | `payments` | `array` | `+` | | Массив `PaymentOut[]` (при `refund_amount > 0` добавляется запись со статусом `"refunded"`, `method = "card"`, `receipt_number = "RFD-..."`) |
| 11 | `events` | `array` | `+` | | Массив `OrderEventOut[]`, включая запись перехода `from_status -> "cancelled"` с расчётом возврата/удержания |
| 12 | `user_id`, `customer_name`, `customer_phone`, `customer_email`, `delivery_type`, `delivery_address`, `desired_at`, `comment`, `payment_option`, `subtotal_amount`, `delivery_fee`, `total_amount`, `min_prepayment_amount`, `has_review`, `created_at`, `updated_at`, `items` | `various` | `+` | | Прочие поля модели `OrderOut` (состав и типы идентичны [GET /api/v1/orders/{order_id}](./get-orders-by-id.md)) |

### 2.3. Примеры запросов и ответов

**Запрос (`curl`, отмена гостевого заказа в статусе `new`):**
```bash
curl -X POST "http://127.0.0.1:8000/api/v1/orders/101/cancel" \
  -H "Content-Type: application/json" \
  -d '{
    "reason": "Изменились планы",
    "guest_token": "guest-token-example-0001"
  }'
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
  "status": "cancelled",
  "payment_option": "prepayment",
  "payment_status": "refunded",
  "subtotal_amount": 2790.0,
  "delivery_fee": 500.0,
  "total_amount": 3290.0,
  "min_prepayment_amount": 987.0,
  "paid_amount": 1000.0,
  "refund_amount": 1000.0,
  "retained_amount": 0.0,
  "cancel_reason": "Изменились планы",
  "has_review": false,
  "created_at": "2026-12-30T12:00:00Z",
  "updated_at": "2026-12-30T12:10:00Z",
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
      "id": 303,
      "actor_role": "guest",
      "from_status": "new",
      "to_status": "cancelled",
      "note": "Изменились планы. Возврат 1000.00 ₽.",
      "created_at": "2026-12-30T12:10:00Z"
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
    },
    {
      "id": 402,
      "amount": 1000.0,
      "method": "card",
      "status": "refunded",
      "receipt_number": "RFD-20261230-0101-C3D4",
      "note": "Автоматический возврат при отмене до начала сборки",
      "created_at": "2026-12-30T12:10:00Z"
    }
  ]
}
```

### 2.4. Описание ошибок API

Модель ошибок сервиса (`FastAPI`): `{"detail": "<сообщение>", "error_code": "<код>"}` `[Факт]`.

| № | http-код | описание | логирование | пример |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `401` | Unauthorized (передан недействительный/истёкший JWT или неактивный аккаунт) | Стандартный лог доступа ASGI `[Факт]` | См. `Пример 1. Ошибка авторизации` ниже |
| 2 | `403` | Forbidden (нет прав доступа к отмене заказа) | Стандартный лог доступа ASGI `[Факт]` | См. `Пример 2. Нет доступа к отмене` ниже |
| 3 | `404` | Not Found (заказ не найден) | Стандартный лог доступа ASGI `[Факт]` | См. `Пример 3. Заказ не найден` ниже |
| 4 | `409` | Conflict (статус заказа отличен от `new` и `in_progress`, т.е. `ready`, `completed` или `cancelled`) | Стандартный лог доступа ASGI `[Факт]` | См. `Пример 4. Недопустимый переход статуса` ниже |
| 5 | `422` | Unprocessable Content (невалидный `order_id` или `reason > 500` символов) | Стандартный лог доступа ASGI `[Факт]` | См. `Пример 5. Ошибка валидации параметров` ниже |
| 6 | `500` | Internal Server Error | Логируется платформой ASGI / uvicorn `[Факт]` | См. `Пример 6. Внутренняя ошибка сервиса` ниже |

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
<summary>Пример 2. Нет доступа к отмене (403 Forbidden)</summary>

```json
{
  "detail": "Нет доступа к отмене этого заказа",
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
<summary>Пример 4. Недопустимый переход статуса (409 Conflict)</summary>

```json
{
  "detail": "Отменить заказ покупателем можно только до его готовности",
  "error_code": "INVALID_STATUS_TRANSITION"
}
```

</details>

<details>
<summary>Пример 5. Ошибка валидации параметров (422 Unprocessable Content)</summary>

```json
{
  "detail": "reason: String should have at most 500 characters",
  "error_code": "VALIDATION_ERROR"
}
```

</details>

<details>
<summary>Пример 6. Внутренняя ошибка сервиса (500 Internal Server Error)</summary>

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

Применяется опциональная JWT-аутентификация (`HS256`, `get_optional_user`) с последующей проверкой доступа к заказу (`_authorize_order_access`) по JWT либо `body.guest_token` `[Факт]`:

1. Проверить наличие заголовка `Authorization` со схемой `Bearer <token>`:
   1.1. если заголовок отсутствует или токен пуст, то присвоить `ТЕКУЩИЙ_ПОЛЬЗОВАТЕЛЬ = null` *(одиночное значение)* и перейти к разделу **3.2. Валидация входных параметров**;
   1.2. иначе декодировать JWT (`HS256`, `jwt_secret`), проверить claim `sub` и активную запись в `romashka.users`: если проверка пройдена — сохранить запись в `ТЕКУЩИЙ_ПОЛЬЗОВАТЕЛЬ` и перейти к разделу **3.2. Валидация входных параметров**; иначе сформировать ответ с кодом **401** (`Пример 1. Ошибка авторизации`).

### 3.2. Валидация входных параметров

1. Проверить соответствие `path.order_id` (`integer`) и тела запроса схеме `OrderCancelIn` (`reason` не длиннее 500 символов, `guest_token` — строка или `null`):
   1.1. если проверка не пройдена, то сформировать ответ с кодом **422** (`Пример 5. Ошибка валидации параметров`);
   1.2. иначе перейти к разделу **3.3. Логика работы**.

#### 3.2.2. Дополнительная валидация

`[Отсутствует]`

### 3.3. Логика работы

#### 3.3.1. Проверка заказа, прав доступа и расчёт возврата/удержания

1. Найти запись в `romashka.orders` (с предзагрузкой `items`, `events`, `payments`) по `id == path.order_id`:
   1.1. если запись найдена, то сохранить её в локальную переменную `ЗАКАЗ` *(одиночное значение)* и перейти к шагу **2**;
   1.2. иначе сформировать ответ с кодом **404** (`Пример 3. Заказ не найден`).
2. Проверить право доступа к `ЗАКАЗ` (`_authorize_order_access` с `ТЕКУЩИЙ_ПОЛЬЗОВАТЕЛЬ` и `body.guest_token`):
   2.1. если доступ разрешён, то перейти к шагу **3**;
   2.2. иначе сформировать ответ с кодом **403** (`Пример 2. Нет доступа к отмене`).
3. Проверить допустимость отмены по текущему статусу:
   3.1. если `ЗАКАЗ.status IN ("new", "in_progress")`, то сохранить `ПРЕДЫДУЩИЙ_СТАТУС = ЗАКАЗ.status` *(одиночное значение)* и перейти к шагу **4**;
   3.2. иначе сформировать ответ с кодом **409** (`Пример 4. Недопустимый переход статуса`).
4. Рассчитать финансовый итог отмены покупателем (`calculate_cancellation_settlement`, `cancelled_by_staff = false`):
   4.1. если `q2(ЗАКАЗ.paid_amount) <= Decimal("0.00")`, то присвоить `СУММА_ВОЗВРАТА = 0.00`, `СУММА_УДЕРЖАНИЯ = 0.00`, `НОВЫЙ_СТАТУС_ОПЛАТЫ = "unpaid"`, `ПОЯСНЕНИЕ_РАСЧЕТА = "Без оплаты"` и перейти к блоку **3.3.2. Обновление БД, возврат остатков, уведомления и ответ**;
   4.2. если `ПРЕДЫДУЩИЙ_СТАТУС == "new"`, то присвоить `СУММА_ВОЗВРАТА = q2(ЗАКАЗ.paid_amount)`, `СУММА_УДЕРЖАНИЯ = 0.00`, `НОВЫЙ_СТАТУС_ОПЛАТЫ = "refunded"`, `ПОЯСНЕНИЕ_РАСЧЕТА = "Возврат <СУММА_ВОЗВРАТА> ₽"` и перейти к блоку **3.3.2. Обновление БД, возврат остатков, уведомления и ответ**;
   4.3. иначе (`ПРЕДЫДУЩИЙ_СТАТУС == "in_progress"` и `paid_amount > 0`) присвоить `СУММА_ВОЗВРАТА = 0.00`, `СУММА_УДЕРЖАНИЯ = q2(ЗАКАЗ.paid_amount)`, `НОВЫЙ_СТАТУС_ОПЛАТЫ = "partially_retained"`, `ПОЯСНЕНИЕ_РАСЧЕТА = "Предоплата <СУММА_УДЕРЖАНИЯ> ₽ удержана (отмена после начала сборки)"` и перейти к блоку **3.3.2. Обновление БД, возврат остатков, уведомления и ответ**.

#### 3.3.2. Обновление БД, возврат остатков, уведомления и ответ

1. Сохранить `ТЕКУЩЕЕ_ВРЕМЯ = utcnow()` *(одиночное значение)* и обновить запись в `romashka.orders`:
   <details>
   <summary>Маппинг обновляемых полей romashka.orders</summary>

   | № | name | value |
   | :--- | :--- | :--- |
   | 1 | `status` | `"cancelled"` |
   | 2 | `payment_status` | `НОВЫЙ_СТАТУС_ОПЛАТЫ` |
   | 3 | `refund_amount` | `СУММА_ВОЗВРАТА` |
   | 4 | `retained_amount` | `СУММА_УДЕРЖАНИЯ` |
   | 5 | `cancel_reason` | `body.reason.strip()`, если `body.reason` задана и не пустая строка, иначе `"Отменено покупателем"` |
   | 6 | `updated_at` | `ТЕКУЩЕЕ_ВРЕМЯ` |

   </details>
   Перейти к шагу **2**.
2. Проверить необходимость возврата складских остатков:
   2.1. если `ПРЕДЫДУЩИЙ_СТАТУС == "new"`, то суммировать количества из `ЗАКАЗ.items` (для `item_type == "product"` по `product_id` — `item.quantity`; для `item_type == "custom_bouquet"` по каждому `(pid, qty)` из `custom_config_json.component_stock` — `qty * item.quantity`), выполнить `UPDATE romashka.products SET stock_qty = stock_qty + :qty, updated_at = utcnow() WHERE id = :pid` для каждого `pid` и перейти к шагу **3**;
   2.2. иначе (`ПРЕДЫДУЩИЙ_СТАТУС == "in_progress"`) остатки на склад не возвращать и перейти к шагу **3**.
3. Проверить необходимость создания возвратного платежа:
   3.1. если `СУММА_ВОЗВРАТА > Decimal("0.00")`, то добавить запись в `romashka.payments` и перейти к шагу **4**:
   <details>
   <summary>Маппинг полей таблицы romashka.payments (возврат)</summary>

   | № | name | value |
   | :--- | :--- | :--- |
   | 1 | `order_id` | `ЗАКАЗ.id` |
   | 2 | `amount` | `СУММА_ВОЗВРАТА` |
   | 3 | `method` | `"card"` |
   | 4 | `status` | `"refunded"` |
   | 5 | `receipt_number` | `"RFD-YYYYMMDD-<order_id:04d>-<4_HEX_UPPER>"` |
   | 6 | `note` | `"Автоматический возврат при отмене до начала сборки"` |
   | 7 | `created_at` | `ТЕКУЩЕЕ_ВРЕМЯ` |

   </details>
   3.2. иначе перейти к шагу **4**.
4. Добавить запись события отмены в `romashka.order_events`:
   <details>
   <summary>Маппинг полей таблицы romashka.order_events</summary>

   | № | name | value |
   | :--- | :--- | :--- |
   | 1 | `order_id` | `ЗАКАЗ.id` |
   | 2 | `actor_user_id` | `ТЕКУЩИЙ_ПОЛЬЗОВАТЕЛЬ.id`, если авторизован, иначе `null` |
   | 3 | `actor_role` | `ТЕКУЩИЙ_ПОЛЬЗОВАТЕЛЬ.role`, если авторизован, иначе `"guest"` |
   | 4 | `from_status` | `ПРЕДЫДУЩИЙ_СТАТУС` |
   | 5 | `to_status` | `"cancelled"` |
   | 6 | `note` | `"<ЗАКАЗ.cancel_reason>. <ПОЯСНЕНИЕ_РАСЧЕТА>."` |
   | 7 | `created_at` | `ТЕКУЩЕЕ_ВРЕМЯ` |

   </details>
   Перейти к шагу **5**.
5. Создать уведомления в `romashka.notifications` (с проверкой `romashka.notification_preferences`):
   5.1. для активных сотрудников с ролями `("florist", "manager")` — уведомление типа `"order_status"` о клиентской отмене заказа;
   5.2. если `ЗАКАЗ.user_id != null`, то создать уведомление типа `"order_status"` владельцу заказа с текстом `ПОЯСНЕНИЕ_РАСЧЕТА`; затем перейти к шагу **6**.
6. Зафиксировать транзакцию (`COMMIT`), повторно загрузить заказ из `romashka.orders` (с `items`, `events`, `payments`) и сформировать ответ с кодом **200**:
   <details>
   <summary>Маппинг параметров ответа</summary>

   | № | name | value |
   | :--- | :--- | :--- |
   | 1 | `OrderOut` | Сериализация обновлённого заказа функцией `serialize_order` с `include_guest_token = bool(body.guest_token)` |

   </details>

---

## 4. Схемы и диаграммы

<details>
<summary>Схемы и диаграммы (PlantUML)</summary>

```plantuml
@startuml
actor "Покупатель / Гость" as Client
participant "romashka-api\nPOST /api/v1/orders/{id}/cancel" as API
database "DB romashka" as DB

Client -> API: POST /api/v1/orders/{id}/cancel\n[Authorization?, OrderCancelIn]
API -> DB: SELECT orders + items + events + payments
alt Заказ не найден
    API --> Client: 404 NOT_FOUND
end
API -> API: Проверка прав доступа (_authorize_order_access)
alt Нет доступа
    API --> Client: 403 FORBIDDEN
end
alt status NOT IN ('new', 'in_progress')
    API --> Client: 409 INVALID_STATUS_TRANSITION
end

alt prev_status == 'new'
    API -> API: refund_amount = paid_amount,\nretained_amount = 0,\npayment_status = 'refunded' | 'unpaid'
    API -> DB: UPDATE orders (status='cancelled', refund/retained)
    API -> DB: UPDATE products SET stock_qty = stock_qty + qty
    opt refund_amount > 0
        API -> DB: INSERT payments (status='refunded', receipt='RFD-...')
    end
else prev_status == 'in_progress'
    API -> API: refund_amount = 0,\nretained_amount = paid_amount,\npayment_status = 'partially_retained' | 'unpaid'
    API -> DB: UPDATE orders (status='cancelled', retained_amount)\n(остатки не возвращаются)
end

API -> DB: INSERT order_events (prev_status -> cancelled)
API -> DB: INSERT notifications (florist, manager, и user_id != NULL)
API -> DB: COMMIT
API -> DB: SELECT обновлённый OrderOut
DB --> API: OrderOut
API --> Client: 200 OK (OrderOut)
@enduml
```

</details>
