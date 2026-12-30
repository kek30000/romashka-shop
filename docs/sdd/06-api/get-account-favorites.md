# `GET /api/v1/account/favorites`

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
> **Назначение метода:** Получение списка опубликованных товаров из «Избранного» текущего авторизованного пользователя, отсортированных от недавно добавленных к более ранним (`favorites.created_at DESC`) `[Факт]`.
> - **Реализуемые требования:** `FR-08`
> - **Сервис-владелец:** `romashka-api` (`FastAPI`, роутер `backend/app/routers/auth_account.py`) `[Факт]`
> - **URL:** `test`: `http://127.0.0.1:8000/api/v1/account/favorites` | `prod`: `https://romashka-shop.vercel.app/api/v1/account/favorites`
> - **Идемпотентность / таймауты / ретраи:** Идемпотентный метод чтения без изменения состояния БД; товары в статусах `draft` и `deleted` автоматически исключаются из выборки. Явные серверные таймауты и ретраи на уровне обработчика не заданы `[Факт]`.

---

## 2. Описание

### 2.1. Параметры запроса

| № | name | param type | required | nullable | type | description |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `Authorization` | `header` | `+` | | `string` | Заголовок авторизации формата `Bearer <SYNTHETIC_JWT_TOKEN>` `[Факт]` |

### 2.2. Параметры ответа

Успешный HTTP-статус: **`200 OK`** `[Факт]`. Корневым элементом ответа является JSON-массив объектов `ProductOut` (может быть пустым `[]`).

| № | name | type | required | nullable | description |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `[]` | `array` | `+` | | Массив опубликованных избранных товаров (`ProductOut`) `[Факт]` |
| 1.1 | `[].id` | `integer` | `+` | | Идентификатор товара `[Факт]` |
| 1.2 | `[].title` | `string` | `+` | | Наименование товара `[Факт]` |
| 1.3 | `[].slug` | `string` | `+` | | Уникальный URL-слаг товара `[Факт]` |
| 1.4 | `[].description` | `string` | `+` | | Описание товара `[Факт]` |
| 1.5 | `[].product_type` | `string` | `+` | | Вид товара (`Enum: "mono", "box", "basket", "single", "wrap", "accessory"`) `[Факт]` |
| 1.6 | `[].flower_composition` | `array` | `+` | | Массив строковых тегов состава цветов `[Факт]` |
| 1.7 | `[].image_url` | `string` | `+` | | Ссылка на изображение товара `[Факт]` |
| 1.8 | `[].price` | `number` | `+` | | Базовая цена товара (`RUB`) `[Факт]` |
| 1.9 | `[].promo_price` | `number` | `+` | `+` | Акционная цена (`RUB`), либо `null` `[Факт]` |
| 1.10 | `[].effective_price` | `number` | `+` | | Итоговая действующая цена (`promo_price` при `is_promo == true && promo_price != null`, иначе `price`) `[Факт]` |
| 1.11 | `[].is_promo` | `boolean` | `+` | | Признак акционного товара `[Факт]` |
| 1.12 | `[].is_ready` | `boolean` | `+` | | Признак готовой композиции `[Факт]` |
| 1.13 | `[].is_builder_component` | `boolean` | `+` | | Признак компонента конструктора букетов `[Факт]` |
| 1.14 | `[].stock_qty` | `integer` | `+` | | Текущий остаток на складе (шт.) `[Факт]` |
| 1.15 | `[].in_stock` | `boolean` | `+` | | Признак наличия (`stock_qty > 0`) `[Факт]` |
| 1.16 | `[].is_low_stock` | `boolean` | `+` | | Признак малого остатка (`stock_qty <= 3`) `[Факт]` |
| 1.17 | `[].status` | `string` | `+` | | Статус товара (в этом методе всегда `"published"`) `[Факт]` |
| 1.18 | `[].is_favorite` | `boolean` | `+` | | Признак избранного товара (в этом методе всегда `true`) `[Факт]` |
| 1.19 | `[].created_at` | `string` | `+` | | Дата создания товара (ISO 8601 UTC) `[Факт]` |
| 1.20 | `[].updated_at` | `string` | `+` | | Дата последнего обновления товара (ISO 8601 UTC) `[Факт]` |

### 2.3. Примеры запросов и ответов

**Запрос (`curl`):**
```bash
curl -X GET "http://127.0.0.1:8000/api/v1/account/favorites" \
  -H "Authorization: Bearer <SYNTHETIC_JWT_TOKEN>"
```

**Положительный ответ (`200 OK`):**
```json
[
  {
    "id": 1,
    "title": "Букет «Утренняя роса»",
    "slug": "buket-utrennyaya-rosa",
    "description": "Нежная композиция из пионовидных роз и эвкалипта",
    "product_type": "mono",
    "flower_composition": ["роза", "эвкалипт"],
    "image_url": "/images/bouquet-example-1.jpg",
    "price": 3500.0,
    "promo_price": 2990.0,
    "effective_price": 2990.0,
    "is_promo": true,
    "is_ready": true,
    "is_builder_component": false,
    "stock_qty": 5,
    "in_stock": true,
    "is_low_stock": false,
    "status": "published",
    "is_favorite": true,
    "created_at": "2026-12-29T10:00:00Z",
    "updated_at": "2026-12-29T10:00:00Z"
  }
]
```

### 2.4. Описание ошибок API

| № | http-код | описание | логирование | пример |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `401` | Unauthorized — отсутствует или невалиден JWT, либо пользователь неактивен (`UNAUTHORIZED`) `[Факт]` | Стандартный access-лог ASGI/FastAPI `[Факт]` | См. `Пример 1. Ошибка авторизации` ниже |
| 2 | `500` | Internal Server Error — непредвиденная ошибка сервера (`INTERNAL_ERROR`) `[Факт]` | Стек исключения в stderr ASGI/FastAPI `[Факт]` | См. `Пример 2. Внутренняя ошибка сервиса` ниже |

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
<summary>Пример 2. Внутренняя ошибка сервиса (500 Internal Server Error)</summary>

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

1. Извлечь Bearer-токен из заголовка `Authorization` (`HTTPBearer(auto_error=False)`):
   1.1. если токен отсутствует или пустой, то сформировать ответ с кодом **401** (`Пример 1. Ошибка авторизации`);
   1.2. иначе перейти к шагу **2**.
2. Декодировать и проверить подпись JWT (`HS256`, `settings.jwt_secret`, `exp`):
   2.1. если декодирование не удалось или отсутствует `sub`, то сформировать ответ с кодом **401** (`Пример 1. Ошибка авторизации`);
   2.2. иначе сохранить `int(sub)` в `ИД_ПОЛЬЗОВАТЕЛЯ` *(одиночное значение)* и перейти к шагу **3**.
3. Найти запись в `romashka.users` такую,
   3.1. что:
      3.1.1. `romashka.users.id == ИД_ПОЛЬЗОВАТЕЛЯ` и `romashka.users.is_active == true`
   3.2. если запись найдена, то сохранить её в `ТЕКУЩИЙ_ПОЛЬЗОВАТЕЛЬ` *(одиночное значение)* и перейти к разделу **3.2. Валидация входных параметров**;
   3.3. иначе сформировать ответ с кодом **401** (`Пример 1. Ошибка авторизации`).

### 3.2. Валидация входных параметров

1. Дополнительные параметры `path`, `query` и `body` отсутствуют — перейти к разделу **3.3. Логика работы** `[Факт]`.

#### 3.2.2. Дополнительная валидация

`[Отсутствует]` `[Факт]`.

### 3.3. Логика работы

1. Найти записи в `romashka.products` (с `INNER JOIN romashka.favorites ON romashka.favorites.product_id == romashka.products.id`) такие,
   1.1. что:
      1.1.1. `romashka.favorites.user_id == ТЕКУЩИЙ_ПОЛЬЗОВАТЕЛЬ.id` и `romashka.products.status == "published"`, с сортировкой `romashka.favorites.created_at DESC`
   1.2. если записи найдены, то сохранить их в локальную переменную `ТОВАРЫ_ИЗБРАННОГО[]` *(массив)* и перейти к шагу **2**;
   1.3. иначе присвоить `ТОВАРЫ_ИЗБРАННОГО[] = []` и перейти к шагу **2**.
2. Сформировать множество идентификаторов `ИД_ИЗБРАННОГО[]` *(множество)* из `ТОВАРЫ_ИЗБРАННОГО[]`, сериализовать каждый элемент в `ProductOut` (`serialize_product`: парсинг JSON `flower_composition` с fallback `[]`, расчёт `effective_price`, `in_stock = stock_qty > 0`, `is_low_stock = stock_qty <= 3`, `is_favorite = true`) и сформировать ответ с кодом **200**:
   <details>
   <summary>Маппинг параметров ответа</summary>

   | № | name | value |
   | :--- | :--- | :--- |
   | 1 | `[].id` | `ТОВАР.id` |
   | 2 | `[].title` | `ТОВАР.title` |
   | 3 | `[].slug` | `ТОВАР.slug` |
   | 4 | `[].description` | `ТОВАР.description` |
   | 5 | `[].product_type` | `ТОВАР.product_type` |
   | 6 | `[].flower_composition` | Распарсенный JSON-массив `ТОВАР.flower_composition` (иначе `[]`) |
   | 7 | `[].image_url` | `ТОВАР.image_url` |
   | 8 | `[].price` | `float(ТОВАР.price)` |
   | 9 | `[].promo_price` | `float(ТОВАР.promo_price)` или `null` |
   | 10 | `[].effective_price` | `float(ТОВАР.effective_price)` |
   | 11 | `[].is_promo` | `ТОВАР.is_promo` |
   | 12 | `[].is_ready` | `ТОВАР.is_ready` |
   | 13 | `[].is_builder_component` | `ТОВАР.is_builder_component` |
   | 14 | `[].stock_qty` | `ТОВАР.stock_qty` |
   | 15 | `[].in_stock` | `ТОВАР.stock_qty > 0` |
   | 16 | `[].is_low_stock` | `ТОВАР.stock_qty <= 3` |
   | 17 | `[].status` | `ТОВАР.status` (`"published"`) |
   | 18 | `[].is_favorite` | `true` |
   | 19 | `[].created_at` | `ensure_utc(ТОВАР.created_at)` |
   | 20 | `[].updated_at` | `ensure_utc(ТОВАР.updated_at)` |

   </details>
