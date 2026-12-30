# `POST /api/v1/orders/{order_id}/pay`

> **Правило разбиения:** 1 документ = 1 метод API. Реализация: `backend/app/routers/catalog_orders.py::pay_order`.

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
> **Назначение метода:** `[Факт]` Проведение оплаты (полной, предоплаты не менее 30% или доплаты остатка) по существующему заказу через встроенный платёжный симулятор с поддержкой сценариев `success` и `fail`, формированием электронного чека (`CHK-...`), обновлением `paid_amount`/`payment_status`, записью в журнал заказа и уведомлением авторизованного покупателя. Реквизиты банковских карт (PAN, срок действия, CVV/CVC) не принимаются и не сохраняются (`NFR-01`).
> - **Реализуемые требования:** `FR-06`, `FR-14`, `NFR-01`, `NFR-02`, `NFR-05`
> - **Сервис-владелец:** `romashka-api` (`FastAPI`)
> - **URL:** `test`: `http://127.0.0.1:8000/api/v1/orders/{order_id}/pay` | `prod`: `https://romashka-shop.vercel.app/api/v1/orders/{order_id}/pay`
> - **Идемпотентность / кэширование / таймауты:** `[Факт]` Метод не является идемпотентным по повторному вызову частичной оплаты (каждый успешный вызов увеличивает `paid_amount`, пока остаток `> 0`; при достижении полной оплаты повторный вызов возвращает `409 ALREADY_PAID`). Заголовок `Cache-Control` не устанавливается; прикладные ретраи и отдельные таймауты в коде не заданы (целевой отклик симулятора оплаты по `NFR-05` — до 3 секунд).

---

## 2. Описание

### 2.1. Параметры запроса

| № | name | param type | required | nullable | type | description |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `Authorization` | `header` | | `+` | `string` | Опциональный JWT-токен `Bearer <token>` (HS256) владельца заказа или сотрудника (`florist`, `manager`) |
| 2 | `order_id` | `path` | `+` | | `integer` | Идентификатор оплачиваемого заказа |
| 3 | `amount` | `body` | `+` | | `number` | Сумма платежа (`Decimal`, строго `> 0.00`, округляется до 2 знаков `ROUND_HALF_UP`) |
| 4 | `method` | `body` | `+` | | `string` | Способ оплаты (`Enum: "card", "sbp", "sberpay", "tpay"`) |
| 5 | `simulate_outcome` | `body` | | | `string` | Исход симулятора оплаты (`Enum: "success", "fail"`), по умолчанию `"success"` |
| 6 | `guest_token` | `body` | | `+` | `string` | Токен гостевого заказа (обязателен при оплате гостевого заказа без JWT владельца/сотрудника) |

### 2.2. Параметры ответа

Возвращается актуальный объект заказа `OrderOut` (`200 OK`).

| № | name | type | required | nullable | description |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `id` | `integer` | `+` | | Идентификатор заказа |
| 2 | `order_number` | `string` | `+` | | Номер заказа |
| 3 | `user_id` | `integer` | | `+` | Идентификатор покупателя (`null` для гостя) |
| 4 | `guest_token` | `string` | | `+` | Токен гостя (возвращается только при переданном непустом `body.guest_token`, иначе `null`) |
| 5 | `status` | `string` | `+` | | Текущий статус заказа (оплата не меняет `status`) |
| 6 | `payment_option` | `string` | `+` | | Вариант оплаты (`"prepayment"` / `"full"`) |
| 7 | `payment_status` | `string` | `+` | | Обновлённый статус оплаты: `"paid"` при `paid_amount >= total_amount`, иначе `"prepaid"` |
| 8 | `total_amount` | `number` | `+` | | Общая сумма заказа (`RUB`) |
| 9 | `min_prepayment_amount` | `number` | `+` | | Минимальная предоплата (`30%`, `RUB`) |
| 10 | `paid_amount` | `number` | `+` | | Обновлённая оплаченная сумма (`RUB`) |
| 11 | `refund_amount` | `number` | `+` | | Сумма возврата (`RUB`) |
| 12 | `retained_amount` | `number` | `+` | | Удержанная сумма (`RUB`) |
| 13 | `payments` | `array` | `+` | | Массив `PaymentOut[]`, включая созданный платёж со статусом `"paid"` и номером чека `CHK-YYYYMMDD-<order_id:04d>-<4_HEX_UPPER>` |
| 14 | `events` | `array` | `+` | | Массив `OrderEventOut[]`, включая запись о проведённой оплате и чеке |
| 15 | `items` | `array` | `+` | | Позиции заказа (`OrderItemOut[]`) |
| 16 | `customer_name`, `customer_phone`, `customer_email`, `delivery_type`, `delivery_address`, `desired_at`, `comment`, `subtotal_amount`, `delivery_fee`, `cancel_reason`, `has_review`, `created_at`, `updated_at` | `various` | `+` | | Прочие поля модели `OrderOut` (состав и типы идентичны [GET /api/v1/orders/{order_id}](./get-orders-by-id.md)) |

### 2.3. Примеры запросов и ответов

**Запрос (`curl`, успешная предоплата гостевого заказа):**
```bash
curl -X POST "http://127.0.0.1:8000/api/v1/orders/101/pay" \
  -H "Content-Type: application/json" \
  -d '{
    "amount": 1000.00,
    "method": "sbp",
    "simulate_outcome": "success",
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
    },
    {
      "id": 302,
      "actor_role": "guest",
      "from_status": "new",
      "to_status": "new",
      "note": "Оплата 1000.00 ₽ (sbp), чек CHK-20261230-0101-A1B2",
      "created_at": "2026-12-30T12:05:00Z"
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
| 1 | `400` | Bad Request (симуляция отказа банка при `simulate_outcome = "fail"`; попытка фиксируется в `romashka.payments` со статусом `failed`) | Запись `payments(status='failed')` в БД + лог доступа ASGI `[Факт]` | См. `Пример 1. Ошибка оплаты` ниже |
| 2 | `401` | Unauthorized (передан недействительный/истёкший JWT или неактивный аккаунт) | Стандартный лог доступа ASGI `[Факт]` | См. `Пример 2. Ошибка авторизации` ниже |
| 3 | `403` | Forbidden (нет прав доступа к оплате заказа) | Стандартный лог доступа ASGI `[Факт]` | См. `Пример 3. Нет доступа к оплате` ниже |
| 4 | `404` | Not Found (заказ не найден) | Стандартный лог доступа ASGI `[Факт]` | См. `Пример 4. Заказ не найден` ниже |
| 5 | `409` | Conflict (заказ отменён — `INVALID_STATUS_TRANSITION`, либо уже полностью оплачен — `ALREADY_PAID`) | Стандартный лог доступа ASGI `[Факт]` | См. `Пример 5. Конфликт статуса или повторная оплата` ниже |
| 6 | `422` | Unprocessable Content (ошибка схемы `PaymentIn`, превышение остатка к оплате, сумма ниже 30% предоплаты или ниже полной суммы при `payment_option = "full"`) | Стандартный лог доступа ASGI `[Факт]` | См. `Пример 6. Ошибка валидации суммы оплаты` ниже |
| 7 | `500` | Internal Server Error | Логируется платформой ASGI / uvicorn `[Факт]` | См. `Пример 7. Внутренняя ошибка сервиса` ниже |

<details>
<summary>Пример 1. Ошибка оплаты (400 Bad Request)</summary>

```json
{
  "detail": "Оплата не прошла, попробуйте снова или обратитесь в банк",
  "error_code": "PAYMENT_FAILED"
}
```

</details>

<details>
<summary>Пример 2. Ошибка авторизации (401 Unauthorized)</summary>

```json
{
  "detail": "Недействительный или истёкший токен авторизации",
  "error_code": "UNAUTHORIZED"
}
```

</details>

<details>
<summary>Пример 3. Нет доступа к оплате (403 Forbidden)</summary>

```json
{
  "detail": "Нет доступа к оплате этого заказа",
  "error_code": "FORBIDDEN"
}
```

</details>

<details>
<summary>Пример 4. Заказ не найден (404 Not Found)</summary>

```json
{
  "detail": "Заказ не найден",
  "error_code": "NOT_FOUND"
}
```

</details>

<details>
<summary>Пример 5. Конфликт статуса или повторная оплата (409 Conflict)</summary>

```json
{
  "detail": "Заказ уже полностью оплачен",
  "error_code": "ALREADY_PAID"
}
```

</details>

<details>
<summary>Пример 6. Ошибка валидации суммы оплаты (422 Unprocessable Content)</summary>

```json
{
  "detail": "Минимальная предоплата составляет 30% (987.00 ₽)",
  "error_code": "VALIDATION_ERROR"
}
```

</details>

<details>
<summary>Пример 7. Внутренняя ошибка сервиса (500 Internal Server Error)</summary>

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
   1.2. иначе декодировать JWT (`HS256`, `jwt_secret`), проверить claim `sub` и наличие активной записи в `romashka.users`: если проверка пройдена — сохранить запись в `ТЕКУЩИЙ_ПОЛЬЗОВАТЕЛЬ` и перейти к разделу **3.2. Валидация входных параметров**; иначе сформировать ответ с кодом **401** (`Пример 2. Ошибка авторизации`).

### 3.2. Валидация входных параметров

1. Проверить соответствие `path.order_id` (`integer`) и тела запроса схеме `PaymentIn` (`amount > 0.00`, `method IN ("card", "sbp", "sberpay", "tpay")`, `simulate_outcome IN ("success", "fail")`):
   1.1. если проверка не пройдена, то сформировать ответ с кодом **422** (`Пример 6. Ошибка валидации суммы оплаты`);
   1.2. иначе перейти к разделу **3.3. Логика работы**.

#### 3.2.2. Дополнительная валидация

`[Отсутствует]` *(проверка границ суммы оплаты относительно `total_amount`, `paid_amount` и `min_prepayment_amount` выполняется после загрузки заказа в разделе 3.3 с возвратом `422 VALIDATION_ERROR`)*.

### 3.3. Логика работы

#### 3.3.1. Проверка существования заказа, прав доступа и допустимости суммы

1. Найти запись в `romashka.orders` (с предзагрузкой `items`, `events`, `payments`) по `id == path.order_id`:
   1.1. если запись найдена, то сохранить её в локальную переменную `ЗАКАЗ` *(одиночное значение)* и перейти к шагу **2**;
   1.2. иначе сформировать ответ с кодом **404** (`Пример 4. Заказ не найден`).
2. Проверить доступ к `ЗАКАЗ` (`_authorize_order_access` с `ТЕКУЩИЙ_ПОЛЬЗОВАТЕЛЬ` и `body.guest_token`):
   2.1. если доступ разрешён (сотрудник `florist`/`manager`, владелец `ЗАКАЗ.user_id == ТЕКУЩИЙ_ПОЛЬЗОВАТЕЛЬ.id` или совпадение `secrets.compare_digest(body.guest_token, ЗАКАЗ.guest_token)`), то перейти к шагу **3**;
   2.2. иначе сформировать ответ с кодом **403** (`Пример 3. Нет доступа к оплате`).
3. Проверить статус заказа и остаток к оплате (`ОСТАТОК = q2(ЗАКАЗ.total_amount - ЗАКАЗ.paid_amount)`):
   3.1. если `ЗАКАЗ.status == "cancelled"`, то сформировать ответ с кодом **409** (`Пример 5. Конфликт статуса или повторная оплата`, `error_code = "INVALID_STATUS_TRANSITION"`);
   3.2. если `ОСТАТОК <= Decimal("0.00")`, то сформировать ответ с кодом **409** (`Пример 5. Конфликт статуса или повторная оплата`, `error_code = "ALREADY_PAID"`);
   3.3. иначе вычислить `СУММА_ОПЛАТЫ = q2(body.amount)` *(одиночное значение)* и перейти к шагу **4**.
4. Проверить допустимость `СУММА_ОПЛАТЫ`:
   4.1. если `СУММА_ОПЛАТЫ > ОСТАТОК`, то сформировать ответ с кодом **422** (`Пример 6. Ошибка валидации суммы оплаты`);
   4.2. если `ЗАКАЗ.paid_amount == Decimal("0.00")` и `ЗАКАЗ.payment_option == "prepayment"` и `СУММА_ОПЛАТЫ < ЗАКАЗ.min_prepayment_amount`, то сформировать ответ с кодом **422** (`Пример 6. Ошибка валидации суммы оплаты`);
   4.3. если `ЗАКАЗ.paid_amount == Decimal("0.00")` и `ЗАКАЗ.payment_option == "full"` и `СУММА_ОПЛАТЫ < ОСТАТОК`, то сформировать ответ с кодом **422** (`Пример 6. Ошибка валидации суммы оплаты`);
   4.4. иначе (включая доплату остатка при `ЗАКАЗ.paid_amount > 0`) сохранить `ТЕКУЩЕЕ_ВРЕМЯ = utcnow()` и перейти к блоку **3.3.2. Исполнение платежа в симуляторе и фиксация результата**.

#### 3.3.2. Исполнение платежа в симуляторе и фиксация результата

1. Проверить исход симулятора `body.simulate_outcome`:
   1.1. если `body.simulate_outcome == "fail"`, то добавить запись о неуспешном платеже в `romashka.payments`, выполнить `COMMIT` и сформировать ответ с кодом **400** (`Пример 1. Ошибка оплаты`):
   <details>
   <summary>Маппинг полей таблицы romashka.payments (отказ)</summary>

   | № | name | value |
   | :--- | :--- | :--- |
   | 1 | `order_id` | `ЗАКАЗ.id` |
   | 2 | `amount` | `СУММА_ОПЛАТЫ` |
   | 3 | `method` | `body.method` |
   | 4 | `status` | `"failed"` |
   | 5 | `receipt_number` | `null` |
   | 6 | `note` | `"Симуляция отказа банка"` |
   | 7 | `created_at` | `ТЕКУЩЕЕ_ВРЕМЯ` |

   </details>
   1.2. иначе (`body.simulate_outcome == "success"`) сгенерировать `НОМЕР_ЧЕКА = "CHK-YYYYMMDD-<order_id:04d>-<4_HEX_UPPER>"` *(одиночное значение)* и перейти к шагу **2**.
2. Добавить запись об успешном платеже в `romashka.payments` и обновить `romashka.orders`:
   <details>
   <summary>Маппинг полей таблицы romashka.payments (успех)</summary>

   | № | name | value |
   | :--- | :--- | :--- |
   | 1 | `order_id` | `ЗАКАЗ.id` |
   | 2 | `amount` | `СУММА_ОПЛАТЫ` |
   | 3 | `method` | `body.method` |
   | 4 | `status` | `"paid"` |
   | 5 | `receipt_number` | `НОМЕР_ЧЕКА` |
   | 6 | `note` | `"Оплата через платёжный симулятор (реквизиты карты не сохраняются)"` |
   | 7 | `created_at` | `ТЕКУЩЕЕ_ВРЕМЯ` |

   </details>
   <details>
   <summary>Маппинг обновляемых полей romashka.orders</summary>

   | № | name | value |
   | :--- | :--- | :--- |
   | 1 | `paid_amount` | `q2(ЗАКАЗ.paid_amount + СУММА_ОПЛАТЫ)` |
   | 2 | `payment_status` | `"paid"`, если обновлённый `paid_amount >= ЗАКАЗ.total_amount`, иначе `"prepaid"` |
   | 3 | `updated_at` | `ТЕКУЩЕЕ_ВРЕМЯ` |

   </details>
   Перейти к шагу **3**.
3. Добавить событие оплаты в `romashka.order_events`:
   <details>
   <summary>Маппинг полей таблицы romashka.order_events</summary>

   | № | name | value |
   | :--- | :--- | :--- |
   | 1 | `order_id` | `ЗАКАЗ.id` |
   | 2 | `actor_user_id` | `ТЕКУЩИЙ_ПОЛЬЗОВАТЕЛЬ.id`, если авторизован, иначе `null` |
   | 3 | `actor_role` | `ТЕКУЩИЙ_ПОЛЬЗОВАТЕЛЬ.role`, если авторизован, иначе `"guest"` |
   | 4 | `from_status` | `ЗАКАЗ.status` |
   | 5 | `to_status` | `ЗАКАЗ.status` |
   | 6 | `note` | `"Оплата <СУММА_ОПЛАТЫ> ₽ (<body.method>), чек <НОМЕР_ЧЕКА>"` |
   | 7 | `created_at` | `ТЕКУЩЕЕ_ВРЕМЯ` |

   </details>
   Перейти к шагу **4**.
4. Проверить наличие привязанного пользователя `ЗАКАЗ.user_id`:
   4.1. если `ЗАКАЗ.user_id != null`, то создать уведомление в `romashka.notifications` (`notification_type = "order_status"`, `related_entity_type = "order"`, `related_entity_id = ЗАКАЗ.id`, с проверкой `romashka.notification_preferences`) и перейти к шагу **5**;
   4.2. иначе перейти к шагу **5**.
5. Зафиксировать транзакцию (`COMMIT`), повторно загрузить заказ из `romashka.orders` (с `items`, `events`, `payments`) и сформировать ответ с кодом **200**:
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
participant "romashka-api\nPOST /api/v1/orders/{id}/pay" as API
database "DB romashka" as DB

Client -> API: POST /api/v1/orders/{id}/pay\n[Authorization?, PaymentIn (без PAN/CVV)]
API -> DB: SELECT orders + items + events + payments
alt Заказ не найден
    API --> Client: 404 NOT_FOUND
end
API -> API: Проверка прав доступа (_authorize_order_access)
alt Нет доступа
    API --> Client: 403 FORBIDDEN
end
API -> API: Проверка status != cancelled,\nremaining > 0, min_prepayment / full
alt Нарушение статуса или лимита суммы
    API --> Client: 409 INVALID_STATUS_TRANSITION / ALREADY_PAID\nили 422 VALIDATION_ERROR
end

alt simulate_outcome == "fail"
    API -> DB: INSERT payments (status='failed', receipt_number=NULL)
    API -> DB: COMMIT
    API --> Client: 400 PAYMENT_FAILED
else simulate_outcome == "success"
    API -> API: Генерация чека CHK-YYYYMMDD-NNNN-XXXX
    API -> DB: INSERT payments (status='paid', receipt_number)
    API -> DB: UPDATE orders (paid_amount, payment_status='prepaid'|'paid')
    API -> DB: INSERT order_events (запись оплаты и чека)
    opt order.user_id != NULL
        API -> DB: INSERT notifications (order_status)
    end
    API -> DB: COMMIT
    API -> DB: SELECT обновлённый OrderOut
    DB --> API: OrderOut
    API --> Client: 200 OK (OrderOut)
end
@enduml
```

</details>
