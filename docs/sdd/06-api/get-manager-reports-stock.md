# `GET /api/v1/manager/reports/stock`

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
> **Назначение метода:** Формирование управляющему отчёта «Остатки» по всем неудалённым товарам с оценкой складской стоимости, пометкой дефицита (`stock_qty <= 3`) и количеством единиц в ожидающих согласования заявках на пополнение (`status = "pending"`), в формате JSON или бинарного файла Excel (`.xlsx`) `[Факт]`.
> - **Реализуемые требования:** `FR-04`, `FR-13`, `NFR-01`, `NFR-02`, `NFR-05` `[Требование]`
> - **Сервис-владелец:** `romashka-api` (`backend/app/routers/staff.py`) `[Факт]`
> - **URL:** `test`: `http://127.0.0.1:8000/api/v1/manager/reports/stock` | `prod`: `https://romashka-shop.vercel.app/api/v1/manager/reports/stock` `[Факт]`
> - **Идемпотентность / таймауты / ретраи:** Метод идемпотентен и безопасен (операция только чтения; расчёт отчёта и сборка `.xlsx` выполняются в оперативной памяти без сохранения на диск — `NFR-05`). Прикладные таймауты и ретраи на уровне роутера не заданы `[Факт]`; целевое время отклика API — до 2 с (`NFR-05`) `[Требование]`.

---

## 2. Описание

### 2.1. Параметры запроса

| № | name | param type | required | nullable | type | description |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `Authorization` | `header` | `+` | | `string` | Заголовок авторизации в формате `Bearer <SYNTHETIC_JWT_TOKEN>` (JWT `HS256`, строго роль `manager`) `[Факт]` |
| 2 | `format` | `query` | | | `string` | Формат выгрузки (`Enum: "json", "xlsx"`, по умолчанию `"json"`):<br>• `json` — JSON-объект для онлайн-просмотра<br>• `xlsx` — файл Excel `romashka_stock_report.xlsx` `[Факт]` |

### 2.2. Параметры ответа

#### Вариант A: `format = "json"` (`200 OK`, `Content-Type: application/json`)

| № | name | type | required | nullable | description |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `generated_at` | `string` | `+` | | Дата и время формирования отчёта (ISO 8601, UTC) `[Факт]` |
| 2 | `low_stock_threshold` | `integer` | `+` | | Порог дефицита остатков (значение из настроек — `3`) `[Факт]` |
| 3 | `summary` | `object` | `+` | | Сводные показатели отчёта `[Факт]` |
| 3.1 | `summary.total_sku` | `integer` | `+` | | Общее число активных (неудалённых) SKU `[Факт]` |
| 3.2 | `summary.total_units` | `integer` | `+` | | Суммарное количество единиц на складе `[Факт]` |
| 3.3 | `summary.low_stock_sku` | `integer` | `+` | | Количество SKU в дефиците (`stock_qty <= low_stock_threshold`) `[Факт]` |
| 3.4 | `summary.inventory_value` | `number` | `+` | | Суммарная оценка остатков (`sum(effective_price * stock_qty)`, `RUB`) `[Факт]` |
| 4 | `items` | `array` | `+` | | Детализация по товарам (`array[object]`, сортировка `stock_qty ASC, title ASC`) `[Факт]` |
| 4.1 | `items[].product_id` | `integer` | `+` | | Идентификатор товара `[Факт]` |
| 4.2 | `items[].title` | `string` | `+` | | Наименование товара `[Факт]` |
| 4.3 | `items[].product_type` | `string` | `+` | | Категория / вид товара `[Факт]` |
| 4.4 | `items[].status` | `string` | `+` | | Статус (`"draft"` или `"published"`) `[Факт]` |
| 4.5 | `items[].stock_qty` | `integer` | `+` | | Текущий остаток (шт.) `[Факт]` |
| 4.6 | `items[].is_low_stock` | `boolean` | `+` | | Признак дефицита (`stock_qty <= 3`) `[Факт]` |
| 4.7 | `items[].effective_price` | `number` | `+` | | Актуальная цена за единицу (`RUB`) `[Факт]` |
| 4.8 | `items[].inventory_value` | `number` | `+` | | Оценка остатка позиции (`effective_price * stock_qty`, `RUB`) `[Факт]` |
| 4.9 | `items[].pending_restock_qty` | `integer` | `+` | | Суммарное количество в заявках `restock_requests` со статусом `"pending"` `[Факт]` |

#### Вариант B: `format = "xlsx"` (`200 OK`)

- **Заголовки ответа:**
  - `Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`
  - `Content-Disposition: attachment; filename="romashka_stock_report.xlsx"`
- **Тело ответа:** Бинарный поток `.xlsx` (лист `"Остатки"`, 9 колонок: `ID`, `Наименование`, `Категория`, `Статус`, `Остаток (шт.)`, `Дефицит (≤3)` со значениями `"Да"`/`"Нет"`, `Цена (₽)`, `Оценка остатка (₽)`, `В заявках (шт.)`) `[Факт]`.

### 2.3. Примеры запросов и ответов *(строго синтетические данные!)*

**Запрос (`curl`, JSON):**
```bash
curl -X GET "http://127.0.0.1:8000/api/v1/manager/reports/stock?format=json" \
  -H "Authorization: Bearer <SYNTHETIC_JWT_TOKEN>"
```

**Положительный ответ (`200 OK`, JSON):**
```json
{
  "generated_at": "2026-12-30T13:00:00+00:00",
  "low_stock_threshold": 3,
  "summary": {
    "total_sku": 2,
    "total_units": 12,
    "low_stock_sku": 1,
    "inventory_value": 35440.0
  },
  "items": [
    {
      "product_id": 4,
      "title": "Роза белая (поштучно)",
      "product_type": "single",
      "status": "published",
      "stock_qty": 2,
      "is_low_stock": true,
      "effective_price": 220.0,
      "inventory_value": 440.0,
      "pending_restock_qty": 50
    },
    {
      "product_id": 1,
      "title": "Монобукет из белых ромашек",
      "product_type": "mono",
      "status": "published",
      "stock_qty": 10,
      "is_low_stock": false,
      "effective_price": 3500.0,
      "inventory_value": 35000.0,
      "pending_restock_qty": 0
    }
  ]
}
```

**Запрос (`curl`, Excel):**
```bash
curl -X GET "http://127.0.0.1:8000/api/v1/manager/reports/stock?format=xlsx" \
  -H "Authorization: Bearer <SYNTHETIC_JWT_TOKEN>" \
  -o romashka_stock_report.xlsx
```

### 2.4. Описание ошибок API

| № | http-код | описание | логирование | пример |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `401` | Unauthorized — отсутствует, невалиден или истёк JWT либо пользователь неактивен (`UNAUTHORIZED`) | Стандартный access-лог сервера приложений `[Факт]` | См. `Пример 1. Ошибка авторизации` ниже |
| 2 | `403` | Forbidden — роль пользователя не равна `"manager"` (`FORBIDDEN`) | Стандартный access-лог сервера приложений `[Факт]` | См. `Пример 2. Недостаточно прав доступа` ниже |
| 3 | `422` | Unprocessable Entity — недопустимое значение query-параметра `format` (`VALIDATION_ERROR`) | Стандартный access-лог сервера приложений `[Факт]` | См. `Пример 3. Ошибка валидации параметров` ниже |
| 4 | `500` | Internal Server Error — непредвиденная внутренняя ошибка сервиса (`INTERNAL_ERROR`) | Ошибка фиксируется в стандартном журнале сервера приложений без раскрытия stack trace клиенту (`NFR-01`) `[Факт]` | См. `Пример 4. Внутренняя ошибка сервиса` ниже |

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
<summary>Пример 3. Ошибка валидации параметров (422 Unprocessable Entity)</summary>

```json
{
  "detail": "query.format: Input should be 'json' or 'xlsx'",
  "error_code": "VALIDATION_ERROR"
}
```

</details>

<details>
<summary>Пример 4. Внутренняя ошибка сервиса (500 Internal Server Error)</summary>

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
   3.2. если запись найдена, то сохранить её в локальную переменную `УПРАВЛЯЮЩИЙ` *(одиночное значение)* и перейти к шагу **4**;
   3.3. иначе сформировать ответ с кодом **401** (`Пример 1. Ошибка авторизации`).
4. Проверить выполнение условия такого,
   4.1. что:
      4.1.1. `УПРАВЛЯЮЩИЙ.role == "manager"`
   4.2. если условие выполняется, то перейти к разделу **3.2. Валидация входных параметров**;
   4.3. иначе сформировать ответ с кодом **403** (`Пример 2. Недостаточно прав доступа`).

### 3.2. Валидация входных параметров

1. Проверить соответствие query-параметра `format` схеме раздела **2.1. Параметры запроса**:
   1.1. если `format` не передан, то установить `ФОРМАТ = "json"` *(одиночное значение)* и перейти к разделу **3.3. Логика работы**;
   1.2. если `format IN ("json", "xlsx")`, то сохранить его в `ФОРМАТ` *(одиночное значение)* и перейти к разделу **3.3. Логика работы**;
   1.3. иначе сформировать ответ с кодом **422** (`Пример 3. Ошибка валидации параметров`).

#### 3.2.2. Дополнительная валидация

`[Отсутствует]`

### 3.3. Логика работы

1. Выбрать все записи из `romashka.products` такие,
   1.1. что:
      1.1.1. `romashka.products.status != "deleted"`
   1.2. отсортировать по `romashka.products.stock_qty ASC, romashka.products.title ASC`, сохранить в локальную переменную `ТОВАРЫ[]` *(массив)* и перейти к шагу **2**.
2. Выполнить агрегирующий запрос к `romashka.restock_requests` (`SELECT product_id, SUM(quantity) ... GROUP BY product_id`) такой,
   2.1. что:
      2.1.1. `romashka.restock_requests.status == "pending"`
   2.2. сохранить полученное отображение в локальную переменную `ОЖИДАЕМЫЕ_ПОПОЛНЕНИЯ[]` *(ассоциативный массив `product_id -> sum_qty`)* и перейти к шагу **3**.
3. Инициализировать порог `ПОРОГ_ДЕФИЦИТА = 3` *(одиночное значение)*, счётчики `ВСЕГО_ЕДИНИЦ = 0`, `ДЕФИЦИТНЫХ_SKU = 0`, `ОЦЕНКА_СКЛАДА = Decimal("0.00")` и пустой массив `СТРОКИ_ОТЧЁТА[]` *(массив)*. Для каждого элемента `ТОВАР` из `ТОВАРЫ[]`:
   3.1. вычислить `ЦЕНА = q2(ТОВАР.effective_price)`, `СТОИМОСТЬ_ПОЗИЦИИ = q2(ЦЕНА * ТОВАР.stock_qty)`, `ДЕФИЦИТ = (ТОВАР.stock_qty <= ПОРОГ_ДЕФИЦИТА)`;
   3.2. увеличить `ВСЕГО_ЕДИНИЦ += ТОВАР.stock_qty`, `ОЦЕНКА_СКЛАДА = q2(ОЦЕНКА_СКЛАДА + СТОИМОСТЬ_ПОЗИЦИИ)`, и если `ДЕФИЦИТ == true`, увеличить `ДЕФИЦИТНЫХ_SKU += 1`;
   3.3. добавить вычисленный объект строки в `СТРОКИ_ОТЧЁТА[]` (с `pending_restock_qty` из `ОЖИДАЕМЫЕ_ПОПОЛНЕНИЯ[]` или `0`) и по завершении цикла сформировать структуру `ДАННЫЕ_ОТЧЁТА` *(одиночное значение)* и перейти к шагу **4**.
4. Проверить выполнение условия такого,
   4.1. что:
      4.1.1. `ФОРМАТ == "xlsx"`
   4.2. если условие выполняется, то сгенерировать в памяти книгу Excel (лист `"Остатки"`, 9 колонок из `ДАННЫЕ_ОТЧЁТА.items`) и сформировать ответ с кодом **200**, заголовками `Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`, `Content-Disposition: attachment; filename="romashka_stock_report.xlsx"` и бинарным телом файла;
   4.3. иначе сформировать ответ с кодом **200** в формате JSON:
      <details>
      <summary>Маппинг параметров ответа (JSON)</summary>

      | № | name | value |
      | :--- | :--- | :--- |
      | 1 | `generated_at` | `utcnow().isoformat()` |
      | 2 | `low_stock_threshold` | `ПОРОГ_ДЕФИЦИТА` (`3`) |
      | 3 | `summary.total_sku` | `len(СТРОКИ_ОТЧЁТА[])` |
      | 4 | `summary.total_units` | `ВСЕГО_ЕДИНИЦ` |
      | 5 | `summary.low_stock_sku` | `ДЕФИЦИТНЫХ_SKU` |
      | 6 | `summary.inventory_value` | `float(ОЦЕНКА_СКЛАДА)` |
      | 7 | `items[]` | `СТРОКИ_ОТЧЁТА[]` |

      </details>
