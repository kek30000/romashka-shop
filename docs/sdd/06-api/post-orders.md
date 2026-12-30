# `POST /api/v1/orders`

> **Правило разбиения:** 1 документ = 1 метод API. Реализация: `backend/app/routers/catalog_orders.py::create_order`.

- **Метки:** `service=romashka-api`, `method=POST`, `type=method`, `auth=none`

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
> **Назначение метода:** `[Факт]` Создание нового заказа (`guest` или авторизованный пользователь) с проверкой ключа идемпотентности, валидацией и расчётом готовых товаров и авторских букетов, атомарным списанием складских остатков (`NFR-04`), расчётом стоимости доставки и минимальной предоплаты (30%), фиксацией снимков позиций, записью стартового события в журнал и уведомлением сотрудников (`florist`, `manager`) о новом заказе и малых остатках (`<= 3`).
> - **Реализуемые требования:** `FR-05`, `FR-02`, `FR-11`, `FR-14`, `NFR-02`, `NFR-04`
> - **Сервис-владелец:** `romashka-api` (`FastAPI`)
> - **URL:** `test`: `http://127.0.0.1:8000/api/v1/orders` | `prod`: `https://romashka-shop.vercel.app/api/v1/orders`
> - **Идемпотентность / кэширование / таймауты:** `[Факт]` Поддерживается опциональный заголовок `Idempotency-Key` (уникальный индекс `romashka.orders.idempotency_key`, обрезка пробелов и усечение до 64 символов): при повторном запросе с тем же ключом возвращается ранее созданный заказ с кодом `201 Created` без повторного списания остатков. Ответ не кэшируется. Все изменения БД выполняются в одной транзакции SQLAlchemy; отдельные таймауты и авторетраи в коде не заданы (целевой отклик по `NFR-05` — до 2 секунд).

---

## 2. Описание

### 2.1. Параметры запроса

| № | name | param type | required | nullable | type | description |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `Authorization` | `header` | | `+` | `string` | Опциональный JWT-токен `Bearer <token>` (HS256). Если не передан — заказ оформляется как гостевой с генерацией `guest_token` |
| 2 | `Idempotency-Key` | `header` | | `+` | `string` | Опциональный ключ идемпотентности (пробелы по краям удаляются, усекается до 64 символов; пустая/пробельная строка игнорируется) |
| 3 | `customer_name` | `body` | `+` | | `string` | Имя покупателя (`2..100` символов) |
| 4 | `customer_phone` | `body` | `+` | | `string` | Контактный телефон (`7..32` символа) |
| 5 | `customer_email` | `body` | | `+` | `string` | Email покупателя (формат `EmailStr`, нормализуется в нижний регистр) |
| 6 | `delivery_type` | `body` | `+` | | `string` | Способ получения (`Enum: "pickup", "delivery"`) |
| 7 | `delivery_address` | `body` | | `+` | `string` | Адрес доставки (`max_length = 300`). Обязателен (`len(strip) >= 5`) при `delivery_type = "delivery"` |
| 8 | `desired_at` | `body` | `+` | | `string` | Желаемые дата и время готовности/доставки (ISO 8601, приводится к UTC) |
| 9 | `payment_option` | `body` | `+` | | `string` | Вариант оплаты (`Enum: "prepayment", "full"`) |
| 10 | `comment` | `body` | | `+` | `string` | Комментарий к заказу (`max_length = 500`) |
| 11 | `items` | `body` | `+` | | `array` | Непустой массив позиций заказа (`min_length = 1`) |
| 11.1 | `items[].item_type` | `body` | `+` | | `string` | Тип позиции (`Enum: "product", "custom_bouquet"`) |
| 11.2 | `items[].product_id` | `body` | | `+` | `integer` | Идентификатор готового товара (обязателен при `item_type = "product"`) |
| 11.3 | `items[].quantity` | `body` | | | `integer` | Количество единиц позиции (`1..100`, по умолчанию `1`) |
| 11.4 | `items[].custom_bouquet` | `body` | | `+` | `object` | Конфигурация авторского букета `CustomBouquetConfig` (обязательна при `item_type = "custom_bouquet"`): `flowers[]` (`product_id`, `quantity` `1..201`, `min_length = 1`), `wrap_product_id`, `accessories[]`, `gift_note` (до 300 символов) |

### 2.2. Параметры ответа

Статус ответа: **`201 Created`** (`OrderOut`).

| № | name | type | required | nullable | description |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `id` | `integer` | `+` | | Идентификатор созданного заказа |
| 2 | `order_number` | `string` | `+` | | Уникальный номер заказа формата `ROM-YYYYMMDD-<6_HEX_UPPER>` |
| 3 | `user_id` | `integer` | | `+` | Идентификатор авторизованного покупателя (`null` для гостевого заказа) |
| 4 | `guest_token` | `string` | | `+` | Токен гостевого доступа (`token_urlsafe(24)`): возвращается только для гостевого заказа (`user_id == null`), иначе `null` |
| 5 | `customer_name` | `string` | `+` | | Имя покупателя |
| 6 | `customer_phone` | `string` | `+` | | Телефон покупателя |
| 7 | `customer_email` | `string` | | `+` | Email покупателя |
| 8 | `delivery_type` | `string` | `+` | | Способ получения (`"pickup"` / `"delivery"`) |
| 9 | `delivery_address` | `string` | | `+` | Адрес доставки |
| 10 | `desired_at` | `string` | `+` | | Желаемые дата и время (ISO 8601 UTC) |
| 11 | `comment` | `string` | | `+` | Комментарий к заказу |
| 12 | `status` | `string` | `+` | | Статус заказа (`"new"` при создании) |
| 13 | `payment_option` | `string` | `+` | | Вариант оплаты (`"prepayment"` / `"full"`) |
| 14 | `payment_status` | `string` | `+` | | Статус оплаты (`"unpaid"` при создании) |
| 15 | `subtotal_amount` | `number` | `+` | | Сумма позиций без доставки (`RUB`) |
| 16 | `delivery_fee` | `number` | `+` | | Стоимость доставки (`0.0` при `pickup` или `subtotal_amount >= 5000.0`, иначе `500.0`) |
| 17 | `total_amount` | `number` | `+` | | Итого к оплате (`subtotal_amount + delivery_fee`) |
| 18 | `min_prepayment_amount` | `number` | `+` | | Минимальная предоплата (`30%` от `total_amount`, `ROUND_HALF_UP`) |
| 19 | `paid_amount` | `number` | `+` | | Оплаченная сумма (`0.0` при создании) |
| 20 | `refund_amount` | `number` | `+` | | Сумма возврата (`0.0` при создании) |
| 21 | `retained_amount` | `number` | `+` | | Удержанная сумма (`0.0` при создании) |
| 22 | `cancel_reason` | `string` | | `+` | Причина отмены (`null` при создании) |
| 23 | `has_review` | `boolean` | `+` | | Наличие отзыва по заказу (`false` при создании) |
| 24 | `created_at` | `string` | `+` | | Дата и время создания (ISO 8601 UTC) |
| 25 | `updated_at` | `string` | `+` | | Дата и время обновления (ISO 8601 UTC) |
| 26 | `items` | `array` | `+` | | Снимки позиций заказа (`OrderItemOut[]`) |
| 26.1 | `items[].id` | `integer` | `+` | | Идентификатор позиции |
| 26.2 | `items[].item_type` | `string` | `+` | | `"product"` или `"custom_bouquet"` |
| 26.3 | `items[].product_id` | `integer` | | `+` | Идентификатор товара (`null` для `custom_bouquet`) |
| 26.4 | `items[].title_snapshot` | `string` | `+` | | Зафиксированное название позиции |
| 26.5 | `items[].image_snapshot` | `string` | | `+` | URL изображения позиции |
| 26.6 | `items[].unit_price` | `number` | `+` | | Цена единицы на момент заказа (`RUB`) |
| 26.7 | `items[].quantity` | `integer` | `+` | | Количество |
| 26.8 | `items[].line_total` | `number` | `+` | | Сумма позиции (`RUB`) |
| 26.9 | `items[].custom_config` | `object` | | `+` | Десериализованный состав авторского букета (`lines[]`, `gift_note`, `component_stock`) или `null` |
| 27 | `events` | `array` | `+` | | Журнал событий заказа (`OrderEventOut[]`: `id`, `actor_role`, `from_status`, `to_status`, `note`, `created_at`) |
| 28 | `payments` | `array` | `+` | | Платежи по заказу (`PaymentOut[]`, при создании `[]`) |

### 2.3. Примеры запросов и ответов

**Запрос (`curl`, гостевой заказ с `Idempotency-Key`):**
```bash
curl -X POST "http://127.0.0.1:8000/api/v1/orders" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: idem-order-example-0001" \
  -d '{
    "customer_name": "Анна Тестовая",
    "customer_phone": "+7 (900) 000-00-00",
    "customer_email": "customer@example.com",
    "delivery_type": "delivery",
    "delivery_address": "г. Москва, ул. Цветочная, д. 1, кв. 10",
    "desired_at": "2026-12-30T16:00:00Z",
    "payment_option": "prepayment",
    "comment": "Позвонить за 15 минут",
    "items": [
      { "item_type": "product", "product_id": 1, "quantity": 1 }
    ]
  }'
```

**Положительный ответ (`201 Created`):**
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
  "payment_status": "unpaid",
  "subtotal_amount": 2790.0,
  "delivery_fee": 500.0,
  "total_amount": 3290.0,
  "min_prepayment_amount": 987.0,
  "paid_amount": 0.0,
  "refund_amount": 0.0,
  "retained_amount": 0.0,
  "cancel_reason": null,
  "has_review": false,
  "created_at": "2026-12-30T12:00:00Z",
  "updated_at": "2026-12-30T12:00:00Z",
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
  "payments": []
}
```

### 2.4. Описание ошибок API

Модель ошибок сервиса (`FastAPI`): `{"detail": "<сообщение>", "error_code": "<код>"}` `[Факт]`.

| № | http-код | описание | логирование | пример |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `401` | Unauthorized (передан недействительный/истёкший JWT или неактивный аккаунт) | Стандартный лог доступа ASGI `[Факт]` | См. `Пример 1. Ошибка авторизации` ниже |
| 2 | `404` | Not Found (готовый товар или компонент конструктора не найден либо `status != "published"`) | Стандартный лог доступа ASGI `[Факт]` | См. `Пример 2. Товар недоступен` ниже |
| 3 | `409` | Conflict (недостаточно складского остатка при расчёте или атомарном списании) | Стандартный лог доступа ASGI `[Факт]` | См. `Пример 3. Недостаточно товара на складе` ниже |
| 4 | `422` | Unprocessable Content (ошибка схемы `OrderCreateIn`: адрес доставки `< 5` символов, отсутствует `product_id`/`custom_bouquet`, пустой `items` и др.) | Стандартный лог доступа ASGI `[Факт]` | См. `Пример 4. Ошибка валидации параметров` ниже |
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
<summary>Пример 2. Товар недоступен (404 Not Found)</summary>

```json
{
  "detail": "Один из выбранных товаров больше не доступен",
  "error_code": "PRODUCT_UNAVAILABLE"
}
```

</details>

<details>
<summary>Пример 3. Недостаточно товара на складе (409 Conflict)</summary>

```json
{
  "detail": "Недостаточно товара «Полевое утро» на складе (доступно: 1 шт.)",
  "error_code": "INSUFFICIENT_STOCK"
}
```

</details>

<details>
<summary>Пример 4. Ошибка валидации параметров (422 Unprocessable Content)</summary>

```json
{
  "detail": "Value error, Для доставки необходимо указать адрес (не менее 5 символов)",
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

Применяется опциональная JWT-аутентификация (`HS256`, зависимость `get_optional_user`) `[Факт]`:

1. Проверить наличие заголовка `Authorization` со схемой `Bearer <token>`:
   1.1. если заголовок отсутствует или токен пуст, то присвоить `ТЕКУЩИЙ_ПОЛЬЗОВАТЕЛЬ = null` *(одиночное значение)* и перейти к разделу **3.2. Валидация входных параметров**;
   1.2. иначе декодировать JWT с `jwt_secret` и `HS256` и перейти к шагу **2**.
2. Проверить валидность JWT и наличие claim `sub`:
   2.1. если токен невалиден, истёк или `sub` отсутствует, то сформировать ответ с кодом **401** (`Пример 1. Ошибка авторизации`);
   2.2. иначе найти в `romashka.users` запись с `id == int(sub)` и `is_active == true`: если найдена — сохранить в `ТЕКУЩИЙ_ПОЛЬЗОВАТЕЛЬ` и перейти к разделу **3.2. Валидация входных параметров**; иначе сформировать ответ с кодом **401** (`Пример 1. Ошибка авторизации`).

### 3.2. Валидация входных параметров

1. Проверить соответствие тела запроса схеме `OrderCreateIn` раздела **2.1. Параметры запроса**:
   1.1. если схема не соблюдена, то сформировать ответ с кодом **422** (`Пример 4. Ошибка валидации параметров`);
   1.2. иначе перейти к подразделу **3.2.2. Дополнительная валидация**.

#### 3.2.2. Дополнительная валидация

1. Проверить межполевые ограничения (`@model_validator` Pydantic) `[Факт]`:
   1.1. для каждого элемента `items[]`: при `item_type == "product"` должен быть задан `product_id != null`; при `item_type == "custom_bouquet"` должен быть задан `custom_bouquet != null`;
   1.2. при `delivery_type == "delivery"` должно выполняться `delivery_address != null` и `len(delivery_address.strip()) >= 5`;
   1.3. если все условия выполнены, то перейти к разделу **3.3. Логика работы**;
   1.4. иначе сформировать ответ с кодом **422** (`Пример 4. Ошибка валидации параметров`).

### 3.3. Логика работы

#### 3.3.1. Проверка идемпотентности

1. Нормализовать заголовок `Idempotency-Key`: если он передан и не пуст после `strip()`, сохранить первые 64 символа в локальную переменную `КЛЮЧ_ИДЕМПОТЕНТНОСТИ` *(одиночное значение)*, иначе присвоить `null` и перейти к шагу **2**.
2. Проверить наличие `КЛЮЧ_ИДЕМПОТЕНТНОСТИ`:
   2.1. если `КЛЮЧ_ИДЕМПОТЕНТНОСТИ != null`, то найти запись в `romashka.orders` (с предзагрузкой `items`, `events`, `payments`), где `romashka.orders.idempotency_key == КЛЮЧ_ИДЕМПОТЕНТНОСТИ`:
      2.1.1. если запись найдена, то сериализовать её (включая `guest_token` только при `user_id == null`), сформировать ответ с кодом **201** и завершить выполнение;
   2.2. иначе (ключ не задан или заказ с таким ключом не найден) перейти к блоку **3.3.2. Подготовка позиций и расчёт сумм**.

#### 3.3.2. Подготовка позиций и расчёт сумм

1. Инициализировать локальные переменные `ТРЕБУЕМЫЕ_ОСТАТКИ = {}` *(словарь `product_id -> qty`)*, `ПОДГОТОВЛЕННЫЕ_ПОЗИЦИИ[] = []` *(массив)*, `ПОДИТОГ = Decimal("0.00")` *(одиночное значение)* и перейти к шагу **2**.
2. Для каждой позиции `req_item` из `body.items[]` выполнить:
   2.1. если `req_item.item_type == "product"`, то найти запись в `romashka.products` по `id == req_item.product_id`:
      2.1.1. если запись не найдена или `status != "published"`, то сформировать ответ с кодом **404** (`Пример 2. Товар недоступен`); иначе увеличить `ТРЕБУЕМЫЕ_ОСТАТКИ[prod.id]` на `req_item.quantity`, вычислить `ЦЕНА_ЕД = q2(prod.effective_price)`, `СУММА_СТРОКИ = q2(ЦЕНА_ЕД * req_item.quantity)`, прибавить к `ПОДИТОГ`, добавить снимок позиции в `ПОДГОТОВЛЕННЫЕ_ПОЗИЦИИ[]`;
   2.2. иначе (`req_item.item_type == "custom_bouquet"`) выполнить расчёт и проверку компонентов по логике [POST /api/v1/builder/price](./post-builder-price.md) (`price_custom_bouquet`):
      2.2.1. при недоступности компонента сформировать ответ **404** (`Пример 2. Товар недоступен`), при нехватке остатка — **409** (`Пример 3. Недостаточно товара на складе`); иначе для каждого `(pid, qty)` из карты компонентов увеличить `ТРЕБУЕМЫЕ_ОСТАТКИ[pid]` на `qty * req_item.quantity`, рассчитать `СУММА_СТРОКИ = q2(total_price * req_item.quantity)`, прибавить к `ПОДИТОГ`, сформировать JSON `custom_config_json` (`lines`, `gift_note`, `component_stock`) и добавить позицию в `ПОДГОТОВЛЕННЫЕ_ПОЗИЦИИ[]` с `image_snapshot = "/images/bouquet-chamomile.jpg"`;
   2.3. после обработки всех элементов `body.items[]` перейти к блоку **3.3.3. Атомарное списание остатков и расчёт итогов**.

#### 3.3.3. Атомарное списание остатков и расчёт итогов

1. Отсортировать ключи `ТРЕБУЕМЫЕ_ОСТАТКИ` по возрастанию `product_id` (предотвращение взаимоблокировок в БД) и для каждой пары `(product_id, qty)` выполнить атомарное обновление `romashka.products`:
   <details>
   <summary>Маппинг обновления romashka.products</summary>

   | № | name | value |
   | :--- | :--- | :--- |
   | 1 | `WHERE id` | `product_id` |
   | 2 | `WHERE status` | `"published"` |
   | 3 | `WHERE stock_qty` | `>= qty` |
   | 4 | `SET stock_qty` | `stock_qty - qty` |
   | 5 | `SET updated_at` | `utcnow()` |

   </details>
   1.1. если `rowcount == 0`, то выполнить чтение `romashka.products` по `id == product_id`: если запись не найдена или `status != "published"`, откатить транзакцию и сформировать ответ **404** (`Пример 2. Товар недоступен`); иначе откатить транзакцию и сформировать ответ **409** (`Пример 3. Недостаточно товара на складе`);
   1.2. иначе обновить ORM-экземпляр товара, добавить его в `ОБНОВЛЕННЫЕ_ТОВАРЫ[]` *(массив)* и после списания всех позиций перейти к шагу **2**.
2. Рассчитать финансовые и служебные параметры заказа:
   2.1. если `delivery_type == "pickup"` или `ПОДИТОГ >= Decimal("5000.00")`, то `СТОИМОСТЬ_ДОСТАВКИ = Decimal("0.00")`; иначе `СТОИМОСТЬ_ДОСТАВКИ = Decimal("500.00")`;
   2.2. вычислить `ИТОГОВАЯ_СУММА = q2(ПОДИТОГ + СТОИМОСТЬ_ДОСТАВКИ)`, `МИН_ПРЕДОПЛАТА = q2(ИТОГОВАЯ_СУММА * Decimal("0.30"))`, `ТЕКУЩЕЕ_ВРЕМЯ = utcnow()`, `НОМЕР_ЗАКАЗА = "ROM-YYYYMMDD-<6_HEX_UPPER>"`;
   2.3. если `ТЕКУЩИЙ_ПОЛЬЗОВАТЕЛЬ == null`, то сгенерировать `ТОКЕН_ГОСТЯ = token_urlsafe(24)`, иначе присвоить `ТОКЕН_ГОСТЯ = null`; перейти к блоку **3.3.4. Сохранение заказа, уведомления и ответ**.

#### 3.3.4. Сохранение заказа, уведомления и ответ

1. Добавить запись в `romashka.orders` и выполнить `flush()` для получения `ЗАКАЗ.id`:
   <details>
   <summary>Маппинг полей таблицы romashka.orders</summary>

   | № | name | value |
   | :--- | :--- | :--- |
   | 1 | `order_number` | `НОМЕР_ЗАКАЗА` |
   | 2 | `user_id` | `ТЕКУЩИЙ_ПОЛЬЗОВАТЕЛЬ.id`, если авторизован, иначе `null` |
   | 3 | `guest_token` | `ТОКЕН_ГОСТЯ` |
   | 4 | `idempotency_key` | `КЛЮЧ_ИДЕМПОТЕНТНОСТИ` |
   | 5 | `customer_name` | `body.customer_name.strip()` |
   | 6 | `customer_phone` | `body.customer_phone.strip()` |
   | 7 | `customer_email` | `body.customer_email.strip().lower()`, если задан, иначе `null` |
   | 8 | `delivery_type` | `body.delivery_type` |
   | 9 | `delivery_address` | `body.delivery_address.strip()`, если задан, иначе `null` |
   | 10 | `desired_at` | `ensure_utc(body.desired_at)` |
   | 11 | `comment` | `body.comment.strip()`, если задан, иначе `null` |
   | 12 | `status` | `"new"` |
   | 13 | `payment_option` | `body.payment_option` |
   | 14 | `payment_status` | `"unpaid"` |
   | 15 | `subtotal_amount` | `ПОДИТОГ` |
   | 16 | `delivery_fee` | `СТОИМОСТЬ_ДОСТАВКИ` |
   | 17 | `total_amount` | `ИТОГОВАЯ_СУММА` |
   | 18 | `min_prepayment_amount` | `МИН_ПРЕДОПЛАТА` |
   | 19 | `paid_amount` | `0.00` |
   | 20 | `refund_amount` | `0.00` |
   | 21 | `retained_amount` | `0.00` |
   | 22 | `created_at` / `updated_at` | `ТЕКУЩЕЕ_ВРЕМЯ` |

   </details>
   Перейти к шагу **2**.
2. Добавить все элементы `ПОДГОТОВЛЕННЫЕ_ПОЗИЦИИ[]` в `romashka.order_items` (привязав `order_id = ЗАКАЗ.id`) и добавить стартовое событие в `romashka.order_events`:
   <details>
   <summary>Маппинг полей таблицы romashka.order_events</summary>

   | № | name | value |
   | :--- | :--- | :--- |
   | 1 | `order_id` | `ЗАКАЗ.id` |
   | 2 | `actor_user_id` | `ТЕКУЩИЙ_ПОЛЬЗОВАТЕЛЬ.id`, если авторизован, иначе `null` |
   | 3 | `actor_role` | `ТЕКУЩИЙ_ПОЛЬЗОВАТЕЛЬ.role`, если авторизован, иначе `"guest"` |
   | 4 | `from_status` | `null` |
   | 5 | `to_status` | `"new"` |
   | 6 | `note` | `"Заказ оформлен и ожидает оплаты/подтверждения"` |
   | 7 | `created_at` | `ТЕКУЩЕЕ_ВРЕМЯ` |

   </details>
   Перейти к шагу **3**.
3. Сформировать уведомления сотрудникам в `romashka.notifications` (только активным пользователям `romashka.users` с `role IN ("florist", "manager")`, у которых тип уведомления не отключён в `romashka.notification_preferences`):
   3.1. добавить уведомление типа `"new_order"` (`related_entity_type = "order"`, `related_entity_id = ЗАКАЗ.id`);
   3.2. для каждого товара из `ОБНОВЛЕННЫЕ_ТОВАРЫ[]`, у которого `status == "published"` и `stock_qty <= 3`, создать (или обновить текст существующего непрочитанного с `dedupe_unread = true`) уведомление типа `"low_stock"` (`related_entity_type = "product"`, `related_entity_id = prod.id`); перейти к шагу **4**.
4. Зафиксировать транзакцию (`COMMIT`), загрузить созданный заказ из `romashka.orders` вместе со связями `items`, `events`, `payments` и проверить наличие отзыва в `romashka.reviews`, затем сформировать ответ с кодом **201**:
   <details>
   <summary>Маппинг параметров ответа</summary>

   | № | name | value |
   | :--- | :--- | :--- |
   | 1 | `OrderOut` | Сериализация загруженного заказа функцией `serialize_order` с параметром `include_guest_token = (ТЕКУЩИЙ_ПОЛЬЗОВАТЕЛЬ == null)` |

   </details>

---

## 4. Схемы и диаграммы

<details>
<summary>Схемы и диаграммы (PlantUML)</summary>

```plantuml
@startuml
actor "Покупатель / Гость" as Client
participant "romashka-api\nPOST /api/v1/orders" as API
database "DB romashka" as DB

Client -> API: POST /api/v1/orders\n[Authorization?, Idempotency-Key?, OrderCreateIn]
API -> API: Опциональная проверка JWT\nи валидация OrderCreateIn (401 / 422)

alt Idempotency-Key задан
    API -> DB: SELECT orders WHERE idempotency_key = :key
    alt Заказ уже существует
        DB --> API: existing order
        API --> Client: 201 Created (existing OrderOut)
    end
end

API -> DB: SELECT products (готовые товары и компоненты букета)
alt Товар/компонент недоступен
    API --> Client: 404 PRODUCT_UNAVAILABLE
end

loop По каждому product_id по возрастанию ID
    API -> DB: UPDATE products SET stock_qty = stock_qty - :qty\nWHERE id = :id AND status = 'published' AND stock_qty >= :qty
    alt rowcount == 0 (нехватка остатка / снят с публикации)
        API -> DB: ROLLBACK
        API --> Client: 409 INSUFFICIENT_STOCK / 404 PRODUCT_UNAVAILABLE
    end
end

API -> API: Расчёт delivery_fee (0 / 500 ₽),\ntotal_amount, min_prepayment (30%), guest_token
API -> DB: INSERT orders, order_items, order_events
API -> DB: INSERT notifications (new_order, low_stock <= 3)
API -> DB: COMMIT
API -> DB: SELECT order + items + events + payments + reviews
DB --> API: OrderOut
API --> Client: 201 Created (OrderOut)
@enduml
```

</details>
