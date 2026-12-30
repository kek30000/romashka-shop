# `GET /api/v1/florist/orders`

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
> **Назначение метода:** Получение очереди всех заказов магазина для рабочего места флориста и управляющего с опциональной фильтрацией по статусу и сортировкой от самых ранних заказов к новым (`created_at ASC`) `[Факт]`.
> - **Реализуемые требования:** `FR-04`, `FR-07`, `NFR-01`, `NFR-02`, `NFR-05` `[Требование]`
> - **Сервис-владелец:** `romashka-api` (`backend/app/routers/staff.py`) `[Факт]`
> - **URL:** `test`: `http://127.0.0.1:8000/api/v1/florist/orders` | `prod`: `https://romashka-shop.vercel.app/api/v1/florist/orders` `[Факт]`
> - **Идемпотентность / таймауты / ретраи:** Метод идемпотентен и безопасен (операция только чтения, состояние БД не изменяется). Прикладные таймауты и ретраи на уровне роутера не заданы `[Факт]`; целевое время отклика API — до 2 с (`NFR-05`) `[Требование]`.

---

## 2. Описание

### 2.1. Параметры запроса

| № | name | param type | required | nullable | type | description |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `Authorization` | `header` | `+` | | `string` | Заголовок авторизации в формате `Bearer <SYNTHETIC_JWT_TOKEN>` (JWT `HS256`, роли `florist`, `manager`) `[Факт]` |
| 2 | `status` | `query` | | `+` | `string` | Опциональный фильтр по статусу заказа. Допустимые бизнес-значения в БД (`Enum: "new", "in_progress", "ready", "completed", "cancelled"`). Если не передан или передана пустая строка — возвращаются заказы во всех статусах `[Факт]` |

### 2.2. Параметры ответа

Корневой элемент ответа (`200 OK`) — JSON-массив объектов заказов (`array[object]`), отсортированный по `created_at ASC` `[Факт]`.

| № | name | type | required | nullable | description |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `[].id` | `integer` | `+` | | Идентификатор заказа `[Факт]` |
| 2 | `[].order_number` | `string` | `+` | | Уникальный номер заказа (например, `ROM-20261230-0001`) `[Факт]` |
| 3 | `[].user_id` | `integer` | `+` | `+` | Идентификатор пользователя-заказчика или `null` для гостевого заказа `[Факт]` |
| 4 | `[].guest_token` | `string` | `+` | `+` | Гостевой токен; в ответах данного метода всегда возвращается `null` (`include_guest_token = false`) `[Факт]` |
| 5 | `[].customer_name` | `string` | `+` | | Имя заказчика `[Факт]` |
| 6 | `[].customer_phone` | `string` | `+` | | Телефон заказчика `[Факт]` |
| 7 | `[].customer_email` | `string` | `+` | `+` | Email заказчика или `null` `[Факт]` |
| 8 | `[].delivery_type` | `string` | `+` | | Способ получения (`Enum: "pickup", "delivery"`):<br>• `pickup` — самовывоз<br>• `delivery` — доставка `[Факт]` |
| 9 | `[].delivery_address` | `string` | `+` | `+` | Адрес доставки или `null` при самовывозе `[Факт]` |
| 10 | `[].desired_at` | `string` | `+` | | Желаемые дата и время готовности (ISO 8601, UTC) `[Факт]` |
| 11 | `[].comment` | `string` | `+` | `+` | Комментарий покупателя к заказу или `null` `[Факт]` |
| 12 | `[].status` | `string` | `+` | | Статус заказа (`Enum: "new", "in_progress", "ready", "completed", "cancelled"`):<br>• `new` — Новый<br>• `in_progress` — В работе<br>• `ready` — Собран / Готов<br>• `completed` — Получен<br>• `cancelled` — Отменён `[Факт]` |
| 13 | `[].payment_option` | `string` | `+` | | Вариант оплаты (`Enum: "prepayment", "full"`) `[Факт]` |
| 14 | `[].payment_status` | `string` | `+` | | Статус оплаты (`Enum: "unpaid", "prepaid", "paid", "refunded", "partially_retained"`) `[Факт]` |
| 15 | `[].subtotal_amount` | `number` | `+` | | Сумма позиций заказа (`RUB`) `[Факт]` |
| 16 | `[].delivery_fee` | `number` | `+` | | Стоимость доставки (`RUB`) `[Факт]` |
| 17 | `[].total_amount` | `number` | `+` | | Итоговая сумма заказа (`RUB`) `[Факт]` |
| 18 | `[].min_prepayment_amount` | `number` | `+` | | Минимальная сумма предоплаты (`30%` от `total_amount`, `RUB`) `[Факт]` |
| 19 | `[].paid_amount` | `number` | `+` | | Оплаченная сумма (`RUB`) `[Факт]` |
| 20 | `[].refund_amount` | `number` | `+` | | Возвращённая сумма (`RUB`) `[Факт]` |
| 21 | `[].retained_amount` | `number` | `+` | | Удержанная сумма предоплаты (`RUB`) `[Факт]` |
| 22 | `[].cancel_reason` | `string` | `+` | `+` | Причина отмены или `null` `[Факт]` |
| 23 | `[].has_review` | `boolean` | `+` | | Признак наличия отзыва по заказу в `romashka.reviews` `[Факт]` |
| 24 | `[].created_at` | `string` | `+` | | Дата и время создания заказа (ISO 8601, UTC) `[Факт]` |
| 25 | `[].updated_at` | `string` | `+` | | Дата и время последнего обновления заказа (ISO 8601, UTC) `[Факт]` |
| 26 | `[].items` | `array` | `+` | | Позиции заказа (`array[object]`) `[Факт]` |
| 26.1 | `[].items[].id` | `integer` | `+` | | Идентификатор позиции заказа `[Факт]` |
| 26.2 | `[].items[].item_type` | `string` | `+` | | Тип позиции (`Enum: "product", "custom_bouquet"`) `[Факт]` |
| 26.3 | `[].items[].product_id` | `integer` | `+` | `+` | Идентификатор товара или `null` (для авторского букета / удалённого товара) `[Факт]` |
| 26.4 | `[].items[].title_snapshot` | `string` | `+` | | Снимок наименования позиции на момент оформления `[Факт]` |
| 26.5 | `[].items[].image_snapshot` | `string` | `+` | `+` | Снимок URL изображения или `null` `[Факт]` |
| 26.6 | `[].items[].unit_price` | `number` | `+` | | Цена за единицу (`RUB`) `[Факт]` |
| 26.7 | `[].items[].quantity` | `integer` | `+` | | Количество (`>= 1`) `[Факт]` |
| 26.8 | `[].items[].line_total` | `number` | `+` | | Сумма по позиции (`RUB`) `[Факт]` |
| 26.9 | `[].items[].custom_config` | `object` | `+` | `+` | Десериализованная конфигурация авторского букета или `null` `[Факт]` |
| 27 | `[].events` | `array` | `+` | | Журнал событий по заказу (`array[object]`, по `created_at ASC`) `[Факт]` |
| 27.1 | `[].events[].id` | `integer` | `+` | | Идентификатор события `[Факт]` |
| 27.2 | `[].events[].actor_role` | `string` | `+` | | Роль инициатора (`guest`, `customer`, `florist`, `manager`, `system`) `[Факт]` |
| 27.3 | `[].events[].from_status` | `string` | `+` | `+` | Предыдущий статус или `null` для создания заказа `[Факт]` |
| 27.4 | `[].events[].to_status` | `string` | `+` | | Новый статус `[Факт]` |
| 27.5 | `[].events[].note` | `string` | `+` | `+` | Комментарий к событию или `null` `[Факт]` |
| 27.6 | `[].events[].created_at` | `string` | `+` | | Время события (ISO 8601, UTC) `[Факт]` |
| 28 | `[].payments` | `array` | `+` | | Список платежей и возвратов по заказу (`array[object]`, по `created_at ASC`) `[Факт]` |
| 28.1 | `[].payments[].id` | `integer` | `+` | | Идентификатор платежа `[Факт]` |
| 28.2 | `[].payments[].amount` | `number` | `+` | | Сумма операции (`RUB`) `[Факт]` |
| 28.3 | `[].payments[].method` | `string` | `+` | | Способ оплаты (`Enum: "card", "sbp", "sberpay", "tpay"`) `[Факт]` |
| 28.4 | `[].payments[].status` | `string` | `+` | | Статус платежа (`Enum: "paid", "failed", "refunded"`) `[Факт]` |
| 28.5 | `[].payments[].receipt_number` | `string` | `+` | `+` | Номер чека / возврата или `null` `[Факт]` |
| 28.6 | `[].payments[].note` | `string` | `+` | `+` | Примечание к операции или `null` `[Факт]` |
| 28.7 | `[].payments[].created_at` | `string` | `+` | | Дата и время операции (ISO 8601, UTC) `[Факт]` |

### 2.3. Примеры запросов и ответов *(строго синтетические данные!)*

**Запрос (`curl`):**
```bash
curl -X GET "http://127.0.0.1:8000/api/v1/florist/orders?status=new" \
  -H "Authorization: Bearer <SYNTHETIC_JWT_TOKEN>"
```

**Положительный ответ (`200 OK`):**
```json
[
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
    "status": "new",
    "payment_option": "prepayment",
    "payment_status": "prepaid",
    "subtotal_amount": 3500.0,
    "delivery_fee": 500.0,
    "total_amount": 4000.0,
    "min_prepayment_amount": 1200.0,
    "paid_amount": 1200.0,
    "refund_amount": 0.0,
    "retained_amount": 0.0,
    "cancel_reason": null,
    "has_review": false,
    "created_at": "2026-12-30T09:00:00Z",
    "updated_at": "2026-12-30T09:05:00Z",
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
        "id": 301,
        "actor_role": "customer",
        "from_status": null,
        "to_status": "new",
        "note": "Заказ оформлен",
        "created_at": "2026-12-30T09:00:00Z"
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
      }
    ]
  }
]
```

### 2.4. Описание ошибок API

| № | http-код | описание | логирование | пример |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `401` | Unauthorized — отсутствует, невалиден или истёк JWT либо учётная запись неактивна/не найдена (`UNAUTHORIZED`) | Стандартный access-лог сервера приложений; отдельное прикладное логирование в роутере не ведётся `[Факт]` | См. `Пример 1. Ошибка авторизации` ниже |
| 2 | `403` | Forbidden — роль пользователя не входит в `{"florist", "manager"}` (`FORBIDDEN`) | Стандартный access-лог сервера приложений; отдельное прикладное логирование в роутере не ведётся `[Факт]` | См. `Пример 2. Недостаточно прав доступа` ниже |
| 3 | `500` | Internal Server Error — непредвиденная внутренняя ошибка сервиса (`INTERNAL_ERROR`) | Ошибка фиксируется в стандартном журнале сервера приложений без раскрытия stack trace клиенту (`NFR-01`) `[Факт]` | См. `Пример 3. Внутренняя ошибка сервиса` ниже |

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
<summary>Пример 3. Внутренняя ошибка сервиса (500 Internal Server Error)</summary>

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
2. Декодировать и проверить подпись и срок действия JWT-токена по алгоритму `HS256` (`jwt_secret`):
   2.1. если подпись недействительна, токен истёк или в payload отсутствует `sub`, то сформировать ответ с кодом **401** (`Пример 1. Ошибка авторизации`);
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

1. Проверить соответствие query-параметра `status` схеме раздела **2.1. Параметры запроса** (допускается отсутствие параметра или любая строка; серверная проверка перечисления `Enum` на уровне FastAPI для данного query-параметра не применяется `[Факт]`):
   1.1. если параметр `status` передан и не является пустой строкой, то сохранить его в локальную переменную `ФИЛЬТР_СТАТУСА` *(одиночное значение)* и перейти к разделу **3.3. Логика работы**;
   1.2. иначе установить `ФИЛЬТР_СТАТУСА = null` *(одиночное значение)* и перейти к разделу **3.3. Логика работы**.

#### 3.2.2. Дополнительная валидация

`[Отсутствует]`

### 3.3. Логика работы

1. Проверить выполнение условия такого,
   1.1. что:
      1.1.1. `ФИЛЬТР_СТАТУСА != null`
   1.2. если условие выполняется, то выполнить выборку записей из `romashka.orders` с жадной загрузкой связанных таблиц `romashka.order_items`, `romashka.order_events` (сортировка `created_at ASC`) и `romashka.payments` (сортировка `created_at ASC`), удовлетворяющих условию `romashka.orders.status == ФИЛЬТР_СТАТУСА`, с сортировкой `romashka.orders.created_at ASC`, сохранить результат в локальную переменную `ЗАКАЗЫ[]` *(массив)* и перейти к шагу **2**;
   1.3. иначе выполнить выборку всех записей из `romashka.orders` с жадной загрузкой `romashka.order_items`, `romashka.order_events` (сортировка `created_at ASC`) и `romashka.payments` (сортировка `created_at ASC`) с сортировкой `romashka.orders.created_at ASC`, сохранить результат в локальную переменную `ЗАКАЗЫ[]` *(массив)* и перейти к шагу **2**.
2. Для каждой записи `ЗАКАЗ` из массива `ЗАКАЗЫ[]` выполнить поиск признака наличия отзыва в `romashka.reviews` такого,
   2.1. что:
      2.1.1. `romashka.reviews.order_id == ЗАКАЗ.id` (`LIMIT 1`)
   2.2. если запись найдена, то установить `ЕСТЬ_ОТЗЫВ = true` *(одиночное значение)* и перейти к следующему шагу;
   2.3. иначе установить `ЕСТЬ_ОТЗЫВ = false` *(одиночное значение)* и перейти к следующему шагу.
3. Сформировать ответ с кодом **200**, сериализовав каждый элемент `ЗАКАЗЫ[]` в объект ответа (`guest_token` принудительно устанавливается в `null`, даты нормализуются в UTC, `custom_config_json` десериализуется из JSON в объект либо `null` при отсутствии/ошибке парсинга):
   <details>
   <summary>Маппинг параметров ответа</summary>

   | № | name | value |
   | :--- | :--- | :--- |
   | 1 | `[].id` | `ЗАКАЗ.id` (`romashka.orders.id`) |
   | 2 | `[].order_number` | `ЗАКАЗ.order_number` |
   | 3 | `[].user_id` | `ЗАКАЗ.user_id` |
   | 4 | `[].guest_token` | `null` |
   | 5 | `[].customer_name` | `ЗАКАЗ.customer_name` |
   | 6 | `[].customer_phone` | `ЗАКАЗ.customer_phone` |
   | 7 | `[].customer_email` | `ЗАКАЗ.customer_email` |
   | 8 | `[].delivery_type` | `ЗАКАЗ.delivery_type` |
   | 9 | `[].delivery_address` | `ЗАКАЗ.delivery_address` |
   | 10 | `[].desired_at` | `ensure_utc(ЗАКАЗ.desired_at)` |
   | 11 | `[].comment` | `ЗАКАЗ.comment` |
   | 12 | `[].status` | `ЗАКАЗ.status` |
   | 13 | `[].payment_option` | `ЗАКАЗ.payment_option` |
   | 14 | `[].payment_status` | `ЗАКАЗ.payment_status` |
   | 15 | `[].subtotal_amount` | `float(ЗАКАЗ.subtotal_amount)` |
   | 16 | `[].delivery_fee` | `float(ЗАКАЗ.delivery_fee)` |
   | 17 | `[].total_amount` | `float(ЗАКАЗ.total_amount)` |
   | 18 | `[].min_prepayment_amount` | `float(ЗАКАЗ.min_prepayment_amount)` |
   | 19 | `[].paid_amount` | `float(ЗАКАЗ.paid_amount)` |
   | 20 | `[].refund_amount` | `float(ЗАКАЗ.refund_amount)` |
   | 21 | `[].retained_amount` | `float(ЗАКАЗ.retained_amount)` |
   | 22 | `[].cancel_reason` | `ЗАКАЗ.cancel_reason` |
   | 23 | `[].has_review` | `ЕСТЬ_ОТЗЫВ` |
   | 24 | `[].created_at` | `ensure_utc(ЗАКАЗ.created_at)` |
   | 25 | `[].updated_at` | `ensure_utc(ЗАКАЗ.updated_at)` |
   | 26 | `[].items[]` | Маппинг записей `romashka.order_items` (`id`, `item_type`, `product_id`, `title_snapshot`, `image_snapshot`, `unit_price`, `quantity`, `line_total`, `custom_config = json.loads(custom_config_json)`) |
   | 27 | `[].events[]` | Маппинг записей `romashka.order_events` (`id`, `actor_role`, `from_status`, `to_status`, `note`, `ensure_utc(created_at)`) |
   | 28 | `[].payments[]` | Маппинг записей `romashka.payments` (`id`, `amount`, `method`, `status`, `receipt_number`, `note`, `ensure_utc(created_at)`) |

   </details>
