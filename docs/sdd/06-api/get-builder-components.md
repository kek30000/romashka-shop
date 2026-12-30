# `GET /api/v1/builder/components`

> **Правило разбиения:** 1 документ = 1 метод API. Реализация: `backend/app/routers/catalog_orders.py::get_builder_components`.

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
> **Назначение метода:** `[Факт]` Получение сгруппированного списка доступных на складе (`stock_qty > 0`) опубликованных компонентов для интерактивного конструктора авторского букета: штучных цветов (`single`), обёрток/лент (`wrap`) и аксессуаров (`accessory`).
> - **Реализуемые требования:** `FR-02`
> - **Сервис-владелец:** `romashka-api` (`FastAPI`)
> - **URL:** `test`: `http://127.0.0.1:8000/api/v1/builder/components` | `prod`: `https://romashka-shop.vercel.app/api/v1/builder/components`
> - **Идемпотентность / кэширование / таймауты:** `[Факт]` Метод безопасный и идемпотентный (`GET`); заголовок `Cache-Control` явно не устанавливается; прикладные ретраи и отдельные таймауты в коде не заданы (целевой отклик по `NFR-05` — до 2 секунд).

---

## 2. Описание

### 2.1. Параметры запроса

`[Отсутствует]`

### 2.2. Параметры ответа

| № | name | type | required | nullable | description |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `flowers` | `array` | `+` | | Массив объектов `ProductOut` с `product_type = "single"` и `stock_qty > 0` (сортировка: `price ASC, title ASC`) |
| 2 | `wraps` | `array` | `+` | | Массив объектов `ProductOut` с `product_type = "wrap"` и `stock_qty > 0` (сортировка: `price ASC, title ASC`) |
| 3 | `accessories` | `array` | `+` | | Массив объектов `ProductOut` с `product_type = "accessory"` и `stock_qty > 0` (сортировка: `price ASC, title ASC`) |
| 3.1 | `<group>[].id` | `integer` | `+` | | Идентификатор компонента (структура элементов во всех 3 массивах идентична `ProductOut`) |
| 3.2 | `<group>[].title` | `string` | `+` | | Наименование компонента |
| 3.3 | `<group>[].slug` | `string` | `+` | | URL-слаг |
| 3.4 | `<group>[].description` | `string` | `+` | | Описание компонента |
| 3.5 | `<group>[].product_type` | `string` | `+` | | Тип компонента (`"single"`, `"wrap"` или `"accessory"`) |
| 3.6 | `<group>[].flower_composition` | `array` | `+` | | Массив строк — тегов состава |
| 3.7 | `<group>[].image_url` | `string` | `+` | | URL изображения |
| 3.8 | `<group>[].price` | `number` | `+` | | Базовая цена за единицу (`RUB`) |
| 3.9 | `<group>[].promo_price` | `number` | | `+` | Акционная цена (`RUB`) |
| 3.10 | `<group>[].effective_price` | `number` | `+` | | Действующая цена за единицу (`RUB`) |
| 3.11 | `<group>[].is_promo` | `boolean` | `+` | | Признак акции |
| 3.12 | `<group>[].is_ready` | `boolean` | `+` | | Признак готового букета |
| 3.13 | `<group>[].is_builder_component` | `boolean` | `+` | | Признак компонента конструктора |
| 3.14 | `<group>[].stock_qty` | `integer` | `+` | | Доступный остаток (`> 0`) |
| 3.15 | `<group>[].in_stock` | `boolean` | `+` | | Признак наличия (в ответе метода всегда `true`) |
| 3.16 | `<group>[].is_low_stock` | `boolean` | `+` | | Признак малого остатка (`stock_qty <= 3`) |
| 3.17 | `<group>[].status` | `string` | `+` | | Статус (`"published"`) |
| 3.18 | `<group>[].is_favorite` | `boolean` | `+` | | Признак избранного (всегда `false`, так как метод не использует авторизацию) |
| 3.19 | `<group>[].created_at` | `string` | `+` | | Дата и время создания (ISO 8601 UTC) |
| 3.20 | `<group>[].updated_at` | `string` | `+` | | Дата и время обновления (ISO 8601 UTC) |

### 2.3. Примеры запросов и ответов

**Запрос (`curl`):**
```bash
curl -X GET "http://127.0.0.1:8000/api/v1/builder/components"
```

**Положительный ответ (`200 OK`):**
```json
{
  "flowers": [
    {
      "id": 10,
      "title": "Ромашка кустовая",
      "slug": "romashka-kustovaya",
      "description": "Свежая кустовая ромашка поштучно",
      "product_type": "single",
      "flower_composition": ["Ромашка"],
      "image_url": "/images/single-chamomile.jpg",
      "price": 180.0,
      "promo_price": null,
      "effective_price": 180.0,
      "is_promo": false,
      "is_ready": false,
      "is_builder_component": true,
      "stock_qty": 40,
      "in_stock": true,
      "is_low_stock": false,
      "status": "published",
      "is_favorite": false,
      "created_at": "2026-12-30T08:00:00Z",
      "updated_at": "2026-12-30T08:00:00Z"
    }
  ],
  "wraps": [
    {
      "id": 20,
      "title": "Крафт-бумага с атласной лентой",
      "slug": "kraft-bumaga",
      "description": "Натуральная крафт-упаковка",
      "product_type": "wrap",
      "flower_composition": [],
      "image_url": "/images/wrap-kraft.jpg",
      "price": 250.0,
      "promo_price": null,
      "effective_price": 250.0,
      "is_promo": false,
      "is_ready": false,
      "is_builder_component": true,
      "stock_qty": 15,
      "in_stock": true,
      "is_low_stock": false,
      "status": "published",
      "is_favorite": false,
      "created_at": "2026-12-30T08:00:00Z",
      "updated_at": "2026-12-30T08:00:00Z"
    }
  ],
  "accessories": [
    {
      "id": 30,
      "title": "Топпер «С любовью»",
      "slug": "topper-love",
      "description": "Деревянный декоративный топпер",
      "product_type": "accessory",
      "flower_composition": [],
      "image_url": "/images/acc-topper.jpg",
      "price": 150.0,
      "promo_price": null,
      "effective_price": 150.0,
      "is_promo": false,
      "is_ready": false,
      "is_builder_component": true,
      "stock_qty": 12,
      "in_stock": true,
      "is_low_stock": false,
      "status": "published",
      "is_favorite": false,
      "created_at": "2026-12-30T08:00:00Z",
      "updated_at": "2026-12-30T08:00:00Z"
    }
  ]
}
```

### 2.4. Описание ошибок API

Модель ошибок сервиса (`FastAPI`): `{"detail": "<сообщение>", "error_code": "<код>"}` `[Факт]`.

| № | http-код | описание | логирование | пример |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `500` | Internal Server Error | Логируется платформой ASGI / uvicorn `[Факт]` | См. `Пример 1. Внутренняя ошибка сервиса` ниже |

<details>
<summary>Пример 1. Внутренняя ошибка сервиса (500 Internal Server Error)</summary>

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

`[Отсутствует]`

### 3.2. Валидация входных параметров

`[Отсутствует]`

#### 3.2.2. Дополнительная валидация

`[Отсутствует]`

### 3.3. Логика работы

1. Найти записи в `romashka.products` такие,
   1.1. что:
      1.1.1. `romashka.products.status == "published"`
      1.1.2. `romashka.products.product_type IN ("single", "wrap", "accessory")`
      1.1.3. `romashka.products.stock_qty > 0`
   1.2. отсортировать записи по возрастанию `romashka.products.price`, затем по возрастанию `romashka.products.title`, сохранить в локальную переменную `КОМПОНЕНТЫ[]` *(массив)* и перейти к шагу **2**.
2. Распределить элементы `КОМПОНЕНТЫ[]` по трём группам с сохранением порядка сортировки:
   2.1. элементы с `product_type == "single"` сериализовать функцией `serialize_product` (с `favorite_ids = null`) и сохранить в `ЦВЕТЫ[]` *(массив)*;
   2.2. элементы с `product_type == "wrap"` сериализовать функцией `serialize_product` и сохранить в `ОБЕРТКИ[]` *(массив)*;
   2.3. элементы с `product_type == "accessory"` сериализовать функцией `serialize_product` и сохранить в `АКСЕССУАРЫ[]` *(массив)*; затем перейти к шагу **3**.
3. Сформировать ответ с кодом **200**:
   <details>
   <summary>Маппинг параметров ответа</summary>

   | № | name | value |
   | :--- | :--- | :--- |
   | 1 | `flowers` | `ЦВЕТЫ[]` |
   | 2 | `wraps` | `ОБЕРТКИ[]` |
   | 3 | `accessories` | `АКСЕССУАРЫ[]` |

   </details>
