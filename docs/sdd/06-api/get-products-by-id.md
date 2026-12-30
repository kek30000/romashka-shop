# `GET /api/v1/products/{product_id}`

> **Правило разбиения:** 1 документ = 1 метод API. Реализация: `backend/app/routers/catalog_orders.py::get_product_detail`.

- **Метки:** `service=romashka-api`, `method=GET`, `type=method`, `auth=none`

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
> **Назначение метода:** `[Факт]` Получение детальной карточки одного опубликованного товара каталога (`status = published`) с признаком избранного для авторизованного пользователя. Для черновиков (`draft`), мягко удалённых (`deleted`) и несуществующих товаров возвращается `404` с текстом «Объявление больше не доступно».
> - **Реализуемые требования:** `FR-01`, `FR-08`
> - **Сервис-владелец:** `romashka-api` (`FastAPI`)
> - **URL:** `test`: `http://127.0.0.1:8000/api/v1/products/{product_id}` | `prod`: `https://romashka-shop.vercel.app/api/v1/products/{product_id}`
> - **Идемпотентность / кэширование / таймауты:** `[Факт]` Метод безопасный и идемпотентный (`GET`); заголовок `Cache-Control` явно не устанавливается; прикладные ретраи и отдельные таймауты в коде не заданы (целевой отклик по `NFR-05` — до 2 секунд).

---

## 2. Описание

### 2.1. Параметры запроса

| № | name | param type | required | nullable | type | description |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `Authorization` | `header` | | `+` | `string` | Опциональный JWT-токен формата `Bearer <token>` (HS256) для вычисления признака `is_favorite` |
| 2 | `product_id` | `path` | `+` | | `integer` | Идентификатор товара |

### 2.2. Параметры ответа

| № | name | type | required | nullable | description |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `id` | `integer` | `+` | | Идентификатор товара |
| 2 | `title` | `string` | `+` | | Наименование товара |
| 3 | `slug` | `string` | `+` | | URL-слаг |
| 4 | `description` | `string` | `+` | | Подробное описание товара |
| 5 | `product_type` | `string` | `+` | | Вид товара (`Enum: "mono", "box", "basket", "single", "wrap", "accessory"`) |
| 6 | `flower_composition` | `array` | `+` | | Массив строк — тегов цветов в составе букета |
| 7 | `image_url` | `string` | `+` | | URL изображения |
| 8 | `price` | `number` | `+` | | Базовая цена (`RUB`) |
| 9 | `promo_price` | `number` | | `+` | Акционная цена (`RUB`), `null` если не задана |
| 10 | `effective_price` | `number` | `+` | | Действующая цена (`promo_price` при `is_promo = true` и `promo_price != null`, иначе `price`) |
| 11 | `is_promo` | `boolean` | `+` | | Признак участия в акции |
| 12 | `is_ready` | `boolean` | `+` | | Признак готового букета |
| 13 | `is_builder_component` | `boolean` | `+` | | Признак компонента конструктора букетов |
| 14 | `stock_qty` | `integer` | `+` | | Доступный остаток на складе (`>= 0`) |
| 15 | `in_stock` | `boolean` | `+` | | Вычисляемый признак наличия (`stock_qty > 0`) |
| 16 | `is_low_stock` | `boolean` | `+` | | Вычисляемый признак малого остатка (`stock_qty <= 3`) |
| 17 | `status` | `string` | `+` | | Статус товара (`"published"`) |
| 18 | `is_favorite` | `boolean` | `+` | | Признак наличия товара в избранном текущего пользователя (`false` для гостя) |
| 19 | `created_at` | `string` | `+` | | Дата и время создания (ISO 8601 UTC) |
| 20 | `updated_at` | `string` | `+` | | Дата и время последнего обновления (ISO 8601 UTC) |

### 2.3. Примеры запросов и ответов

**Запрос (`curl`):**
```bash
curl -X GET "http://127.0.0.1:8000/api/v1/products/1" \
  -H "Authorization: Bearer <SYNTHETIC_JWT_TOKEN>"
```

**Положительный ответ (`200 OK`):**
```json
{
  "id": 1,
  "title": "Полевое утро",
  "slug": "polevoe-utro",
  "description": "Нежный букет из ромашек и эвкалипта",
  "product_type": "mono",
  "flower_composition": ["Ромашка", "Эвкалипт"],
  "image_url": "/images/bouquet-chamomile.jpg",
  "price": 3200.0,
  "promo_price": 2790.0,
  "effective_price": 2790.0,
  "is_promo": true,
  "is_ready": true,
  "is_builder_component": false,
  "stock_qty": 7,
  "in_stock": true,
  "is_low_stock": false,
  "status": "published",
  "is_favorite": true,
  "created_at": "2026-12-30T08:00:00Z",
  "updated_at": "2026-12-30T08:00:00Z"
}
```

### 2.4. Описание ошибок API

Модель ошибок сервиса (`FastAPI`): `{"detail": "<сообщение>", "error_code": "<код>"}` `[Факт]`.

| № | http-код | описание | логирование | пример |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `401` | Unauthorized (передан недействительный/истёкший JWT или неактивный аккаунт) | Стандартный лог доступа ASGI `[Факт]` | См. `Пример 1. Ошибка авторизации` ниже |
| 2 | `404` | Not Found (товар не существует либо его статус не равен `published`) | Стандартный лог доступа ASGI `[Факт]` | См. `Пример 2. Объявление больше не доступно` ниже |
| 3 | `422` | Unprocessable Content (параметр `product_id` не является целым числом) | Стандартный лог доступа ASGI `[Факт]` | См. `Пример 3. Ошибка валидации параметров` ниже |
| 4 | `500` | Internal Server Error | Логируется платформой ASGI / uvicorn `[Факт]` | См. `Пример 4. Внутренняя ошибка сервиса` ниже |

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
<summary>Пример 2. Объявление больше не доступно (404 Not Found)</summary>

```json
{
  "detail": "Объявление больше не доступно",
  "error_code": "PRODUCT_UNAVAILABLE"
}
```

</details>

<details>
<summary>Пример 3. Ошибка валидации параметров (422 Unprocessable Content)</summary>

```json
{
  "detail": "path.product_id: Input should be a valid integer, unable to parse string as an integer",
  "error_code": "VALIDATION_ERROR"
}
```

</details>

<details>
<summary>Пример 4. Внутренняя ошибка сервиса (500 Internal Server Error)</summary>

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
   1.1. если заголовок отсутствует или токен пуст, то присвоить локальной переменной `ТЕКУЩИЙ_ПОЛЬЗОВАТЕЛЬ` *(одиночное значение)* значение `null` и перейти к разделу **3.2. Валидация входных параметров**;
   1.2. иначе декодировать JWT с использованием `jwt_secret` и алгоритма `HS256` и перейти к шагу **2**.
2. Проверить валидность декодированного JWT и наличие claim `sub`:
   2.1. если токен невалиден, истёк или `sub` отсутствует, то сформировать ответ с кодом **401** (`Пример 1. Ошибка авторизации`);
   2.2. иначе перейти к шагу **3**.
3. Найти запись в `romashka.users` такую,
   3.1. что:
      3.1.1. `romashka.users.id == int(sub)`
      3.1.2. `romashka.users.is_active == true`
   3.2. если запись найдена, то сохранить её в `ТЕКУЩИЙ_ПОЛЬЗОВАТЕЛЬ` *(одиночное значение)* и перейти к разделу **3.2. Валидация входных параметров**;
   3.3. иначе сформировать ответ с кодом **401** (`Пример 1. Ошибка авторизации`).

### 3.2. Валидация входных параметров

1. Проверить соответствие path-параметра `product_id` типу `integer`:
   1.1. если параметр не прошёл проверку на валидность, то сформировать ответ с кодом **422** (`Пример 3. Ошибка валидации параметров`);
   1.2. иначе перейти к разделу **3.3. Логика работы**.

#### 3.2.2. Дополнительная валидация

`[Отсутствует]`

### 3.3. Логика работы

1. Найти запись в `romashka.products` такую,
   1.1. что:
      1.1.1. `romashka.products.id == path.product_id`
   1.2. если запись найдена и `romashka.products.status == "published"`, то сохранить её в локальную переменную `ТОВАР` *(одиночное значение)* и перейти к шагу **2**;
   1.3. иначе сформировать ответ с кодом **404** (`Пример 2. Объявление больше не доступно`).
2. Проверить наличие товара в избранном текущего пользователя:
   2.1. если `ТЕКУЩИЙ_ПОЛЬЗОВАТЕЛЬ != null`, то найти запись в `romashka.favorites`, где `user_id == ТЕКУЩИЙ_ПОЛЬЗОВАТЕЛЬ.id` и `product_id == path.product_id`: если запись найдена, присвоить локальной переменной `В_ИЗБРАННОМ` *(одиночное значение)* `true`, иначе `false`, и перейти к шагу **3**;
   2.2. иначе присвоить `В_ИЗБРАННОМ = false` и перейти к шагу **3**.
3. Сформировать ответ с кодом **200**:
   <details>
   <summary>Маппинг параметров ответа</summary>

   | № | name | value |
   | :--- | :--- | :--- |
   | 1 | `id` | `ТОВАР.id` |
   | 2 | `title` | `ТОВАР.title` |
   | 3 | `slug` | `ТОВАР.slug` |
   | 4 | `description` | `ТОВАР.description` |
   | 5 | `product_type` | `ТОВАР.product_type` |
   | 6 | `flower_composition` | JSON-десериализация `ТОВАР.flower_composition` в массив строк (при ошибке JSON — `[]`) |
   | 7 | `image_url` | `ТОВАР.image_url` |
   | 8 | `price` | `float(ТОВАР.price)` |
   | 9 | `promo_price` | `float(ТОВАР.promo_price)` если `ТОВАР.promo_price != null`, иначе `null` |
   | 10 | `effective_price` | `float(ТОВАР.promo_price)` при `ТОВАР.is_promo == true` и `ТОВАР.promo_price != null`, иначе `float(ТОВАР.price)` |
   | 11 | `is_promo` | `ТОВАР.is_promo` |
   | 12 | `is_ready` | `ТОВАР.is_ready` |
   | 13 | `is_builder_component` | `ТОВАР.is_builder_component` |
   | 14 | `stock_qty` | `ТОВАР.stock_qty` |
   | 15 | `in_stock` | `ТОВАР.stock_qty > 0` |
   | 16 | `is_low_stock` | `ТОВАР.stock_qty <= 3` |
   | 17 | `status` | `ТОВАР.status` |
   | 18 | `is_favorite` | `В_ИЗБРАННОМ` |
   | 19 | `created_at` | `ensure_utc(ТОВАР.created_at)` |
   | 20 | `updated_at` | `ensure_utc(ТОВАР.updated_at)` |

   </details>
