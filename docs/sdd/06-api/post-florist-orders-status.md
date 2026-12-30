# `POST /api/v1/florist/orders/{order_id}/status`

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
> **Назначение метода:** Изменение статуса заказа флористом или управляющим в соответствии с конечным автоматом статусов, фиксация события в журнале `romashka.order_events`, выполнение полного возврата и возврата остатков при отмене сотрудником, а также отправка уведомлений покупателю `[Факт]`.
> - **Реализуемые требования:** `FR-04`, `FR-07`, `FR-14`, `NFR-01`, `NFR-02`, `NFR-04`, `NFR-05` `[Требование]`
> - **Сервис-владелец:** `romashka-api` (`backend/app/routers/staff.py`) `[Факт]`
> - **URL:** `test`: `http://127.0.0.1:8000/api/v1/florist/orders/{order_id}/status` | `prod`: `https://romashka-shop.vercel.app/api/v1/florist/orders/{order_id}/status` `[Факт]`
> - **Идемпотентность / таймауты / ретраи:** Метод не идемпотентен: повторный запрос с тем же целевым статусом отклоняется с `409 Conflict` (`INVALID_STATUS_TRANSITION`) ввиду правил конечного автомата переходов. Все изменения БД выполняются в одной транзакции. Прикладные таймауты и ретраи на уровне роутера не заданы `[Факт]`; целевое время отклика API — до 2 с (`NFR-05`) `[Требование]`.

---

## 2. Описание

### 2.1. Параметры запроса

| № | name | param type | required | nullable | type | description |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `Authorization` | `header` | `+` | | `string` | Заголовок авторизации в формате `Bearer <SYNTHETIC_JWT_TOKEN>` (JWT `HS256`, роли `florist`, `manager`) `[Факт]` |
| 2 | `order_id` | `path` | `+` | | `integer` | Идентификатор заказа в `romashka.orders` `[Факт]` |
| 3 | `status` | `body` | `+` | | `string` | Целевой статус заказа (`Enum: "in_progress", "ready", "completed", "cancelled"`) `[Факт]` |
| 4 | `comment` | `body` | | `+` | `string` | Комментарий к смене статуса (макс. `500` символов). **Обязателен при `status = "cancelled"`**: после `strip()` длина должна быть не менее `3` символов `[Факт]` |

### 2.2. Параметры ответа

Положительный ответ (`200 OK`) — обновлённый объект заказа (`OrderOut`) `[Факт]`.

| № | name | type | required | nullable | description |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `id` | `integer` | `+` | | Идентификатор заказа `[Факт]` |
| 2 | `order_number` | `string` | `+` | | Номер заказа `[Факт]` |
| 3 | `user_id` | `integer` | `+` | `+` | Идентификатор пользователя-заказчика или `null` `[Факт]` |
| 4 | `guest_token` | `string` | `+` | `+` | Всегда `null` в ответах данного метода `[Факт]` |
| 5 | `customer_name` | `string` | `+` | | Имя заказчика `[Факт]` |
| 6 | `customer_phone` | `string` | `+` | | Телефон заказчика `[Факт]` |
| 7 | `customer_email` | `string` | `+` | `+` | Email заказчика или `null` `[Факт]` |
| 8 | `delivery_type` | `string` | `+` | | Способ получения (`Enum: "pickup", "delivery"`) `[Факт]` |
| 9 | `delivery_address` | `string` | `+` | `+` | Адрес доставки или `null` `[Факт]` |
| 10 | `desired_at` | `string` | `+` | | Желаемые дата и время готовности (ISO 8601, UTC) `[Факт]` |
| 11 | `comment` | `string` | `+` | `+` | Комментарий покупателя или `null` `[Факт]` |
| 12 | `status` | `string` | `+` | | Новый статус заказа (`Enum: "new", "in_progress", "ready", "completed", "cancelled"`) `[Факт]` |
| 13 | `payment_option` | `string` | `+` | | Вариант оплаты (`Enum: "prepayment", "full"`) `[Факт]` |
| 14 | `payment_status` | `string` | `+` | | Статус оплаты (`Enum: "unpaid", "prepaid", "paid", "refunded", "partially_retained"`) `[Факт]` |
| 15 | `subtotal_amount` | `number` | `+` | | Сумма товаров (`RUB`) `[Факт]` |
| 16 | `delivery_fee` | `number` | `+` | | Стоимость доставки (`RUB`) `[Факт]` |
| 17 | `total_amount` | `number` | `+` | | Итоговая сумма заказа (`RUB`) `[Факт]` |
| 18 | `min_prepayment_amount` | `number` | `+` | | Минимальная сумма предоплаты (`RUB`) `[Факт]` |
| 19 | `paid_amount` | `number` | `+` | | Оплаченная сумма (`RUB`) `[Факт]` |
| 20 | `refund_amount` | `number` | `+` | | Сумма возврата (`RUB`); при отмене оплаченного заказа сотрудником равна `paid_amount` `[Факт]` |
| 21 | `retained_amount` | `number` | `+` | | Удержанная сумма (`RUB`); при отмене сотрудником равна `0.0` `[Факт]` |
| 22 | `cancel_reason` | `string` | `+` | `+` | Причина отмены заказа или `null` `[Факт]` |
| 23 | `has_review` | `boolean` | `+` | | Признак наличия отзыва `[Факт]` |
| 24 | `created_at` | `string` | `+` | | Дата и время создания заказа (ISO 8601, UTC) `[Факт]` |
| 25 | `updated_at` | `string` | `+` | | Дата и время обновления заказа (ISO 8601, UTC) `[Факт]` |
| 26 | `items` | `array` | `+` | | Список позиций заказа (`OrderItemOut[]`) `[Факт]` |
| 27 | `events` | `array` | `+` | | История событий заказа (`OrderEventOut[]`), включая созданное событие смены статуса `[Факт]` |
| 28 | `payments` | `array` | `+` | | Список платежей (`PaymentOut[]`), включая созданную запись возврата при отмене оплаченного заказа `[Факт]` |

### 2.3. Примеры запросов и ответов *(строго синтетические данные!)*

**Запрос (`curl`):**
```bash
curl -X POST "http://127.0.0.1:8000/api/v1/florist/orders/101/status" \
  -H "Authorization: Bearer <SYNTHETIC_JWT_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "status": "cancelled",
    "comment": "Недостаточно свежих цветов для сборки композиции"
  }'
```

**Положительный ответ (`200 OK`):**
```json
{
  "id": 101,
  "order_number": "ROM-20261230-0101",
  "user_id": 12,
  "guest_token": null,
  "customer_name": "Анна Тестовая",
  "customer_phone": "+7 (900) 000-00-00",
  "customer_email": "customer@example.com",
  "delivery_type": "delivery",
  "delivery_address": "г. Москва, ул. Цветочная, д. 1, кв. 10",
  "desired_at": "2026-12-30T15:00:00Z",
  "comment": "Позвонить за 15 минут",
  "status": "cancelled",
  "payment_option": "prepayment",
  "payment_status": "refunded",
  "subtotal_amount": 3500.0,
  "delivery_fee": 500.0,
  "total_amount": 4000.0,
  "min_prepayment_amount": 1200.0,
  "paid_amount": 1200.0,
  "refund_amount": 1200.0,
  "retained_amount": 0.0,
  "cancel_reason": "Недостаточно свежих цветов для сборки композиции",
  "has_review": false,
  "created_at": "2026-12-30T09:00:00Z",
  "updated_at": "2026-12-30T10:15:00Z",
  "items": [
    {
      "id": 201,
      "item_type": "product",
      "product_id": 1,
      "title_snapshot": "Монобукет из белых ромашек",
      "image_snapshot": "/images/chamomile-mono.jpg",
      "unit_price": 3500.0,
      "quantity": 1,
      "line_total": 3500.0,
      "custom_config": null
    }
  ],
  "events": [
    {
      "id": 302,
      "actor_role": "florist",
      "from_status": "new",
      "to_status": "cancelled",
      "note": "Недостаточно свежих цветов для сборки композиции",
      "created_at": "2026-12-30T10:15:00Z"
    }
  ],
  "payments": [
    {
      "id": 401,
      "amount": 1200.0,
      "method": "sbp",
      "status": "paid",
      "receipt_number": "CHK-20261230-0101-A1B2",
      "note": "Предоплата",
      "created_at": "2026-12-30T09:05:00Z"
    },
    {
      "id": 402,
      "amount": 1200.0,
      "method": "card",
      "status": "refunded",
      "receipt_number": "RFD-20261230-0101-C3D4",
      "note": "Полный возврат при отмене сотрудником: Недостаточно свежих цветов для сборки композиции",
      "created_at": "2026-12-30T10:15:00Z"
    }
  ]
}
```

### 2.4. Описание ошибок API

| № | http-код | описание | логирование | пример |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `401` | Unauthorized — отсутствует, невалиден или истёк JWT либо пользователь неактивен (`UNAUTHORIZED`) | Стандартный access-лог сервера приложений; отдельное прикладное логирование в роутере не ведётся `[Факт]` | См. `Пример 1. Ошибка авторизации` ниже |
| 2 | `403` | Forbidden — роль пользователя не входит в `{"florist", "manager"}` (`FORBIDDEN`) | Стандартный access-лог сервера приложений; отдельное прикладное логирование в роутере не ведётся `[Факт]` | См. `Пример 2. Недостаточно прав доступа` ниже |
| 3 | `404` | Not Found — заказ с указанным `order_id` не найден (`NOT_FOUND`) | Стандартный access-лог сервера приложений `[Факт]` | См. `Пример 3. Заказ не найден` ниже |
| 4 | `409` | Conflict — переход из текущего статуса в целевой запрещён конечным автоматом (`INVALID_STATUS_TRANSITION`) | Стандартный access-лог сервера приложений `[Факт]` | См. `Пример 4. Недопустимый переход статуса заказа` ниже |
| 5 | `422` | Unprocessable Entity — ошибка валидации `order_id`, `status` или отсутствие причины при отмене (`VALIDATION_ERROR`) | Стандартный access-лог сервера приложений `[Факт]` | См. `Пример 5. Ошибка валидации параметров` ниже |
| 6 | `500` | Internal Server Error — непредвиденная внутренняя ошибка сервиса (`INTERNAL_ERROR`) | Ошибка фиксируется в стандартном журнале сервера приложений без раскрытия stack trace клиенту (`NFR-01`) `[Факт]` | См. `Пример 6. Внутренняя ошибка сервиса` ниже |

<details>
<summary>Пример 1. Ошибка авторизации (401 Unauthorized)</summary>

```json
{
  "detail": "Требуется авторизация",
  "error_code": "UNAUTHORIZED"
}
```

</details>

<details>
<summary>Пример 2. Недостаточно прав доступа (403 Forbidden)</summary>

```json
{
  "detail": "Недостаточно прав для выполнения операции",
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
<summary>Пример 4. Недопустимый переход статуса заказа (409 Conflict)</summary>

```json
{
  "detail": "Недопустимый переход статуса заказа: Новый → Получен",
  "error_code": "INVALID_STATUS_TRANSITION"
}
```

</details>

<details>
<summary>Пример 5. Ошибка валидации параметров (422 Unprocessable Entity)</summary>

```json
{
  "detail": "Value error, При отмене заказа сотрудником необходимо указать причину (от 3 символов)",
  "error_code": "VALIDATION_ERROR"
}
```

</details>

<details>
<summary>Пример 6. Внутренняя ошибка сервиса (500 Internal Server Error)</summary>

```json
{
  "detail": "Внутренняя ошибка сервера",
  "error_code": "INTERNAL_ERROR"
}
```

</details>

---

## 3. Логика работы метода

### 3.1. Авторизация

1. Извлечь токен из заголовка `Authorization` (`Bearer <token>`):
   1.1. если заголовок отсутствует или токен пуст, то сформировать ответ с кодом **401** (`Пример 1. Ошибка авторизации`);
   1.2. иначе — перейти к шагу **2**.
2. Декодировать JWT (`HS256`):
   2.1. если токен недействителен, истёк или отсутствует `sub`, то сформировать ответ с кодом **401** (`Пример 1. Ошибка авторизации`);
   2.2. иначе сохранить `int(sub)` в локальную переменную `ИД_ПОЛЬЗОВАТЕЛЯ` *(одиночное значение)* и перейти к шагу **3**.
3. Найти запись в `romashka.users` такую,
   3.1. что:
      3.1.1. `romashka.users.id == ИД_ПОЛЬЗОВАТЕЛЯ`
      3.1.2. `romashka.users.is_active == true`
   3.2. если запись найдена, то сохранить её в локальную переменную `СОТРУДНИК` *(одиночное значение)* и перейти к шагу **4**;
   3.3. иначе сформировать ответ с кодом **401** (`Пример 1. Ошибка авторизации`).
4. Проверить выполнение условия такого,
   4.1. что:
      4.1.1. `СОТРУДНИК.role IN ("florist", "manager")`
   4.2. если условие выполняется, то перейти к разделу **3.2. Валидация входных параметров**;
   4.3. иначе сформировать ответ с кодом **403** (`Пример 2. Недостаточно прав доступа`).

### 3.2. Валидация входных параметров

1. Проверить соответствие параметров `order_id`, `status`, `comment` схеме `FloristStatusIn` (раздел **2.1. Параметры запроса**):
   1.1. `order_id` — целое число (`integer`);
   1.2. `status` — одно из значений `"in_progress"`, `"ready"`, `"completed"`, `"cancelled"`;
   1.3. `comment` — `null` либо строка длиной не более `500` символов;
   1.4. если проверка не пройдена, то сформировать ответ с кодом **422** (`Пример 5. Ошибка валидации параметров`);
   1.5. иначе — перейти к шагу **2**.
2. Проверить выполнение условия такого,
   2.1. что:
      2.1.1. `status == "cancelled"` и (`comment == null` или `len(comment.strip()) < 3`)
   2.2. если условие выполняется, то сформировать ответ с кодом **422** (`Пример 5. Ошибка валидации параметров`);
   2.3. иначе — перейти к разделу **3.3. Логика работы**.

#### 3.2.2. Дополнительная валидация

`[Отсутствует]`

### 3.3. Логика работы

#### 3.3.1. Поиск заказа и проверка допустимости перехода

1. Найти запись в `romashka.orders` (с жадной загрузкой `romashka.order_items`, `romashka.order_events`, `romashka.payments`) такую,
   1.1. что:
      1.1.1. `romashka.orders.id == order_id`
   1.2. если запись найдена, то сохранить её в локальную переменную `ЗАКАЗ` *(одиночное значение)*, сохранить `ЗАКАЗ.status` в локальную переменную `ПРЕДЫДУЩИЙ_СТАТУС` *(одиночное значение)* и перейти к шагу **2**;
   1.3. иначе сформировать ответ с кодом **404** (`Пример 3. Заказ не найден`).
2. Проверить выполнение условия допустимости перехода в таблице переходов (`new -> {in_progress, cancelled}`, `in_progress -> {ready, cancelled}`, `ready -> {completed, cancelled}`, `completed -> {}`, `cancelled -> {}`) такого,
   2.1. что:
      2.1.1. пара `(ПРЕДЫДУЩИЙ_СТАТУС, status)` входит в допустимые переходы
   2.2. если условие выполняется, то сохранить `utcnow()` в локальную переменную `ТЕКУЩЕЕ_ВРЕМЯ` *(одиночное значение)* и перейти к шагу **3**;
   2.3. иначе сформировать ответ с кодом **409** (`Пример 4. Недопустимый переход статуса заказа`).
3. Сформировать локальную переменную `ПРИМЕЧАНИЕ` *(одиночное значение)*:
   3.1. если `comment != null` и `comment.strip() != ""`, то установить `ПРИМЕЧАНИЕ = comment.strip()` и перейти к шагу **4**;
   3.2. иначе установить `ПРИМЕЧАНИЕ = "Статус изменён на «<название статуса status>»"` и перейти к шагу **4**.
4. Изменить найденную запись `ЗАКАЗ` в `romashka.orders`:
   <details>
   <summary>Маппинг полей таблицы romashka.orders (базовое обновление)</summary>

   | № | name | value |
   | :--- | :--- | :--- |
   | 1 | `status` | `status` |
   | 2 | `updated_at` | `ТЕКУЩЕЕ_ВРЕМЯ` |

   </details>
   4.1. если `status == "cancelled"`, то перейти к блоку **3.3.2. Обработка отмены заказа сотрудником**;
   4.2. иначе перейти к блоку **3.3.3. Аудит, уведомления и формирование ответа**.

#### 3.3.2. Обработка отмены заказа сотрудником

1. Рассчитать финансовый итог отмены сотрудником (`cancelled_by_staff = true`):
   1.1. если `Decimal(ЗАКАЗ.paid_amount) > 0.00`, то установить `СУММА_ВОЗВРАТА = q2(ЗАКАЗ.paid_amount)` *(одиночное значение)*, `СУММА_УДЕРЖАНИЯ = 0.00` *(одиночное значение)*, `НОВЫЙ_СТАТУС_ОПЛАТЫ = "refunded"` *(одиночное значение)* и перейти к шагу **2**;
   1.2. иначе установить `СУММА_ВОЗВРАТА = 0.00` *(одиночное значение)*, `СУММА_УДЕРЖАНИЯ = 0.00` *(одиночное значение)*, `НОВЫЙ_СТАТУС_ОПЛАТЫ = "unpaid"` *(одиночное значение)* и перейти к шагу **2**.
2. Изменить запись `ЗАКАЗ` в `romashka.orders`:
   <details>
   <summary>Маппинг полей таблицы romashka.orders (отмена)</summary>

   | № | name | value |
   | :--- | :--- | :--- |
   | 1 | `payment_status` | `НОВЫЙ_СТАТУС_ОПЛАТЫ` |
   | 2 | `refund_amount` | `СУММА_ВОЗВРАТА` |
   | 3 | `retained_amount` | `СУММА_УДЕРЖАНИЯ` |
   | 4 | `cancel_reason` | `ПРИМЕЧАНИЕ` |

   </details>
   2.1. перейти к следующему шагу.
3. Сформировать карту возврата остатков `ВОЗВРАТ_ОСТАТКОВ[]` *(массив пар `product_id -> qty`)* по всем позициям `ЗАКАЗ.items`: для `item_type == "product"` с `product_id != null` добавить `item.quantity`; для `item_type == "custom_bouquet"` с `custom_config_json != null` разобрать `component_stock` и добавить `qty * item.quantity` по каждому компоненту. Для каждой пары `(product_id, qty)` из `ВОЗВРАТ_ОСТАТКОВ[]` изменить запись в `romashka.products`:
   <details>
   <summary>Маппинг полей таблицы romashka.products (возврат остатков)</summary>

   | № | name | value |
   | :--- | :--- | :--- |
   | 1 | `stock_qty` | `romashka.products.stock_qty + qty` |
   | 2 | `updated_at` | `utcnow()` |

   </details>
   3.1. перейти к следующему шагу.
4. Проверить выполнение условия такого,
   4.1. что:
      4.1.1. `СУММА_ВОЗВРАТА > 0.00`
   4.2. если условие выполняется, то добавить запись о возврате в `romashka.payments` и перейти к блоку **3.3.3. Аудит, уведомления и формирование ответа**;
      <details>
      <summary>Маппинг полей таблицы romashka.payments</summary>

      | № | name | value |
      | :--- | :--- | :--- |
      | 1 | `order_id` | `ЗАКАЗ.id` |
      | 2 | `amount` | `СУММА_ВОЗВРАТА` |
      | 3 | `method` | `"card"` |
      | 4 | `status` | `"refunded"` |
      | 5 | `receipt_number` | `"RFD-<YYYYMMDD>-<ЗАКАЗ.id:04d>-<4_HEX_UPPER>"` |
      | 6 | `note` | `"Полный возврат при отмене сотрудником: <ПРИМЕЧАНИЕ>"` |
      | 7 | `created_at` | `ТЕКУЩЕЕ_ВРЕМЯ` |

      </details>
   4.3. иначе перейти к блоку **3.3.3. Аудит, уведомления и формирование ответа**.

#### 3.3.3. Аудит, уведомления и формирование ответа

1. Добавить запись в `romashka.order_events`:
   <details>
   <summary>Маппинг полей таблицы romashka.order_events</summary>

   | № | name | value |
   | :--- | :--- | :--- |
   | 1 | `order_id` | `ЗАКАЗ.id` |
   | 2 | `actor_user_id` | `СОТРУДНИК.id` |
   | 3 | `actor_role` | `СОТРУДНИК.role` |
   | 4 | `from_status` | `ПРЕДЫДУЩИЙ_СТАТУС` |
   | 5 | `to_status` | `status` |
   | 6 | `note` | `ПРИМЕЧАНИЕ` |
   | 7 | `created_at` | `ТЕКУЩЕЕ_ВРЕМЯ` |

   </details>
   1.1. перейти к следующему шагу.
2. Проверить выполнение условия такого,
   2.1. что:
      2.1.1. `ЗАКАЗ.user_id != null`
   2.2. если условие выполняется, то сформировать текст уведомления `ТЕКСТ_УВЕДОМЛЕНИЯ` *(одиночное значение)* в зависимости от `status` (`ready` → «Ваш заказ `<order_number>` собран и готов!», `completed` → «Заказ `<order_number>` завершён. Спасибо за покупку!», `cancelled` → «Заказ `<order_number>` отменён магазином. Причина: `<ПРИМЕЧАНИЕ>`.», иначе → «Заказ `<order_number>` переведён в статус «`<название>`».») и перейти к шагу **3**;
   2.3. иначе перейти к шагу **5**.
3. Проверить настройку `romashka.notification_preferences` для `(ЗАКАЗ.user_id, "order_status")`:
   3.1. если запись отсутствует либо `enabled == true`, то добавить запись в `romashka.notifications` и перейти к шагу **4**;
      <details>
      <summary>Маппинг полей таблицы romashka.notifications (order_status)</summary>

      | № | name | value |
      | :--- | :--- | :--- |
      | 1 | `user_id` | `ЗАКАЗ.user_id` |
      | 2 | `notification_type` | `"order_status"` |
      | 3 | `title` | `"Статус заказа <ЗАКАЗ.order_number>"` |
      | 4 | `message` | `ТЕКСТ_УВЕДОМЛЕНИЯ` |
      | 5 | `is_read` | `false` |
      | 6 | `related_entity_type` | `"order"` |
      | 7 | `related_entity_id` | `ЗАКАЗ.id` |
      | 8 | `created_at` | `utcnow()` |

      </details>
   3.2. иначе перейти к шагу **4**.
4. Проверить выполнение условия такого,
   4.1. что:
      4.1.1. `status == "completed"` и в `romashka.notification_preferences` для `(ЗАКАЗ.user_id, "review_reminder")` запись отсутствует либо `enabled == true`
   4.2. если условие выполняется, то добавить запись-напоминание об отзыве в `romashka.notifications` и перейти к шагу **5**;
      <details>
      <summary>Маппинг полей таблицы romashka.notifications (review_reminder)</summary>

      | № | name | value |
      | :--- | :--- | :--- |
      | 1 | `user_id` | `ЗАКАЗ.user_id` |
      | 2 | `notification_type` | `"review_reminder"` |
      | 3 | `title` | `"Оцените заказ <ЗАКАЗ.order_number>"` |
      | 4 | `message` | `"Поделитесь впечатлением и поставьте оценку магазину в личном кабинете."` |
      | 5 | `is_read` | `false` |
      | 6 | `related_entity_type` | `"order"` |
      | 7 | `related_entity_id` | `ЗАКАЗ.id` |
      | 8 | `created_at` | `utcnow()` |

      </details>
   4.3. иначе перейти к шагу **5**.
5. Зафиксировать транзакцию БД (`commit`), повторно загрузить `ЗАКАЗ` из `romashka.orders` (с `items`, `events`, `payments`), проверить наличие отзыва в `romashka.reviews` (`ЕСТЬ_ОТЗЫВ`) и сформировать ответ с кодом **200**:
   <details>
   <summary>Маппинг параметров ответа</summary>

   | № | name | value |
   | :--- | :--- | :--- |
   | 1 | `id` .. `cancel_reason` | Поля обновлённой записи `romashka.orders` (`guest_token = null`, суммы в `float`, даты в UTC) |
   | 2 | `has_review` | `ЕСТЬ_ОТЗЫВ` |
   | 3 | `items[]` | Позиции `romashka.order_items` |
   | 4 | `events[]` | События `romashka.order_events` (сортировка `created_at ASC`) |
   | 5 | `payments[]` | Платежи `romashka.payments` (сортировка `created_at ASC`) |

   </details>

---

## 4. Схемы и диаграммы

<details>
<summary>Диаграмма последовательности смены статуса заказа (PlantUML)</summary>

```plantuml
@startuml
actor "Флорист / Управляющий" as Staff
participant "romashka-api\n(POST /florist/orders/{id}/status)" as API
database "PostgreSQL\n(romashka)" as DB

Staff -> API: POST /api/v1/florist/orders/{order_id}/status\nAuthorization: Bearer <JWT>\n{status, comment}
API -> API: Проверка JWT HS256 и роли (florist/manager)
API -> API: Валидация FloristStatusIn (причина >= 3 симв. при cancelled)
API -> DB: SELECT orders (+ items, events, payments) WHERE id = order_id
alt Заказ не найден
  DB --> API: null
  API --> Staff: 404 NOT_FOUND
else Заказ найден
  DB --> API: order
  API -> API: Проверка ALLOWED_ORDER_TRANSITIONS[prev -> target]
  alt Переход запрещён
    API --> Staff: 409 INVALID_STATUS_TRANSITION
  else Переход допустим
    API -> DB: UPDATE orders SET status, updated_at
    opt status == "cancelled"
      API -> API: calculate_cancellation_settlement(cancelled_by_staff=true)
      API -> DB: UPDATE orders SET payment_status, refund_amount, retained_amount=0, cancel_reason
      API -> DB: UPDATE products SET stock_qty = stock_qty + qty (по всем позициям и компонентам)
      opt refund_amount > 0
        API -> DB: INSERT INTO payments (status='refunded', receipt_number='RFD-...')
      end
    end
    API -> DB: INSERT INTO order_events (actor_user_id, actor_role, from_status, to_status, note)
    opt order.user_id IS NOT NULL
      API -> DB: SELECT notification_preferences & INSERT INTO notifications (order_status)
      opt status == "completed"
        API -> DB: SELECT notification_preferences & INSERT INTO notifications (review_reminder)
      end
    end
    API -> DB: COMMIT & reload order + check reviews
    DB --> API: updated order
    API --> Staff: 200 OK (OrderOut)
  end
end
@enduml
```

</details>
