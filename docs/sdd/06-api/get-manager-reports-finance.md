# `GET /api/v1/manager/reports/finance`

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
> **Назначение метода:** Формирование управляющему финансового отчёта «Финансы» за опциональный период (`date_from`..`date_to`) со сводными показателями (заказы по статусам, валовая сумма, поступления, возвраты, удержания, расходы на согласованные пополнения и чистый денежный итог) и детализацией по заказам в формате JSON или Excel (`.xlsx`) `[Факт]`.
> - **Реализуемые требования:** `FR-04`, `FR-13`, `NFR-01`, `NFR-02`, `NFR-05` `[Требование]`
> - **Сервис-владелец:** `romashka-api` (`backend/app/routers/staff.py`) `[Факт]`
> - **URL:** `test`: `http://127.0.0.1:8000/api/v1/manager/reports/finance` | `prod`: `https://romashka-shop.vercel.app/api/v1/manager/reports/finance` `[Факт]`
> - **Идемпотентность / таймауты / ретраи:** Метод идемпотентен и безопасен (операция только чтения; вычисления в `Decimal` и генерация `.xlsx` выполняются в памяти без локальных файлов — `NFR-02`, `NFR-05`). Прикладные таймауты и ретраи на уровне роутера не заданы `[Факт]`; целевое время отклика API — до 2 с (`NFR-05`) `[Требование]`.

---

## 2. Описание

### 2.1. Параметры запроса

| № | name | param type | required | nullable | type | description |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `Authorization` | `header` | `+` | | `string` | Заголовок авторизации в формате `Bearer <SYNTHETIC_JWT_TOKEN>` (JWT `HS256`, строго роль `manager`) `[Факт]` |
| 2 | `date_from` | `query` | | `+` | `string` | Нижняя граница периода включительно (ISO 8601 `datetime`, нормализуется в UTC; применяется к `orders.created_at` и `restock_requests.updated_at`). По умолчанию `null` (без нижней границы) `[Факт]` |
| 3 | `date_to` | `query` | | `+` | `string` | Верхняя граница периода включительно (ISO 8601 `datetime`, нормализуется в UTC; применяется к `orders.created_at` и `restock_requests.updated_at`). По умолчанию `null` (без верхней границы) `[Факт]` |
| 4 | `format` | `query` | | | `string` | Формат выгрузки (`Enum: "json", "xlsx"`, по умолчанию `"json"`):<br>• `json` — JSON-объект для онлайн-просмотра<br>• `xlsx` — файл Excel `romashka_finance_report.xlsx` `[Факт]` |

### 2.2. Параметры ответа

#### Вариант A: `format = "json"` (`200 OK`, `Content-Type: application/json`)

| № | name | type | required | nullable | description |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `generated_at` | `string` | `+` | | Дата и время формирования отчёта (ISO 8601, UTC) `[Факт]` |
| 2 | `date_from` | `string` | `+` | `+` | Применённая нижняя граница периода (ISO 8601, UTC) или `null` `[Факт]` |
| 3 | `date_to` | `string` | `+` | `+` | Применённая верхняя граница периода (ISO 8601, UTC) или `null` `[Факт]` |
| 4 | `summary` | `object` | `+` | | Сводные финансовые показатели `[Факт]` |
| 4.1 | `summary.orders_total` | `integer` | `+` | | Общее число заказов за период `[Факт]` |
| 4.2 | `summary.orders_by_status` | `object` | `+` | | Счётчики заказов по статусам (`new`, `in_progress`, `ready`, `completed`, `cancelled`) `[Факт]` |
| 4.3 | `summary.gross_orders_amount` | `number` | `+` | | Сумма `total_amount` всех неотменённых (`status != "cancelled"`) заказов (`RUB`) `[Факт]` |
| 4.4 | `summary.total_paid` | `number` | `+` | | Общая сумма поступивших оплат (`paid_amount`, `RUB`) `[Факт]` |
| 4.5 | `summary.total_refunded` | `number` | `+` | | Общая сумма возвратов клиентам (`refund_amount`, `RUB`) `[Факт]` |
| 4.6 | `summary.total_retained` | `number` | `+` | | Общая сумма удержанных предоплат (`retained_amount`, `RUB`) `[Факт]` |
| 4.7 | `summary.restock_expenses` | `number` | `+` | | Сумма `total_cost` по согласованным (`status = "approved"`) заявкам на пополнение за период (`RUB`) `[Факт]` |
| 4.8 | `summary.net_cashflow` | `number` | `+` | | Чистый денежный итог (`total_paid - total_refunded - restock_expenses`, `RUB`) `[Факт]` |
| 5 | `orders` | `array` | `+` | | Детализация заказов (`array[object]`, сортировка `created_at DESC`) `[Факт]` |
| 5.1 | `orders[].order_number` | `string` | `+` | | Номер заказа `[Факт]` |
| 5.2 | `orders[].created_at` | `string` | `+` | | Дата и время создания заказа (ISO 8601, UTC) `[Факт]` |
| 5.3 | `orders[].customer_name` | `string` | `+` | | Имя покупателя `[Факт]` |
| 5.4 | `orders[].status` | `string` | `+` | | Статус заказа `[Факт]` |
| 5.5 | `orders[].payment_status` | `string` | `+` | | Статус оплаты `[Факт]` |
| 5.6 | `orders[].total_amount` | `number` | `+` | | Итоговая сумма заказа (`RUB`) `[Факт]` |
| 5.7 | `orders[].paid_amount` | `number` | `+` | | Оплачено (`RUB`) `[Факт]` |
| 5.8 | `orders[].refund_amount` | `number` | `+` | | Возвращено (`RUB`) `[Факт]` |
| 5.9 | `orders[].retained_amount` | `number` | `+` | | Удержано (`RUB`) `[Факт]` |

#### Вариант B: `format = "xlsx"` (`200 OK`)

- **Заголовки ответа:**
  - `Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`
  - `Content-Disposition: attachment; filename="romashka_finance_report.xlsx"`
- **Тело ответа:** Бинарный поток `.xlsx` из 2 листов:
  1. `"Сводка"` — 2 колонки (`Показатель`, `Значение`) с 7 строками KPI (`Всего заказов`, `Сумма активных и завершённых заказов (₽)`, `Поступило оплат (₽)`, `Возвраты клиентам (₽)`, `Удержанные предоплаты (₽)`, `Закупки пополнения (₽)`, `Чистый денежный итог (₽)`);
  2. `"Заказы"` — 9 колонок (`Номер заказа`, `Дата создания`, `Покупатель`, `Статус`, `Статус оплаты`, `Итого (₽)`, `Оплачено (₽)`, `Возврат (₽)`, `Удержано (₽)`) `[Факт]`.

### 2.3. Примеры запросов и ответов *(строго синтетические данные!)*

**Запрос (`curl`, JSON):**
```bash
curl -X GET "http://127.0.0.1:8000/api/v1/manager/reports/finance?date_from=2026-12-01T00:00:00Z&date_to=2026-12-31T23:59:59Z&format=json" \
  -H "Authorization: Bearer <SYNTHETIC_JWT_TOKEN>"
```

**Положительный ответ (`200 OK`, JSON):**
```json
{
  "generated_at": "2026-12-30T13:10:00+00:00",
  "date_from": "2026-12-01T00:00:00+00:00",
  "date_to": "2026-12-31T23:59:59+00:00",
  "summary": {
    "orders_total": 2,
    "orders_by_status": {
      "new": 0,
      "in_progress": 0,
      "ready": 0,
      "completed": 1,
      "cancelled": 1
    },
    "gross_orders_amount": 4000.0,
    "total_paid": 5200.0,
    "total_refunded": 1200.0,
    "total_retained": 0.0,
    "restock_expenses": 4500.0,
    "net_cashflow": -500.0
  },
  "orders": [
    {
      "order_number": "ROM-20261230-0102",
      "created_at": "2026-12-30T10:00:00+00:00",
      "customer_name": "Иван Тестовый",
      "status": "completed",
      "payment_status": "paid",
      "total_amount": 4000.0,
      "paid_amount": 4000.0,
      "refund_amount": 0.0,
      "retained_amount": 0.0
    },
    {
      "order_number": "ROM-20261230-0101",
      "created_at": "2026-12-30T09:00:00+00:00",
      "customer_name": "Анна Тестовая",
      "status": "cancelled",
      "payment_status": "refunded",
      "total_amount": 4000.0,
      "paid_amount": 1200.0,
      "refund_amount": 1200.0,
      "retained_amount": 0.0
    }
  ]
}
```

**Запрос (`curl`, Excel):**
```bash
curl -X GET "http://127.0.0.1:8000/api/v1/manager/reports/finance?format=xlsx" \
  -H "Authorization: Bearer <SYNTHETIC_JWT_TOKEN>" \
  -o romashka_finance_report.xlsx
```

### 2.4. Описание ошибок API

| № | http-код | описание | логирование | пример |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `401` | Unauthorized — отсутствует, невалиден или истёк JWT либо пользователь неактивен (`UNAUTHORIZED`) | Стандартный access-лог сервера приложений `[Факт]` | См. `Пример 1. Ошибка авторизации` ниже |
| 2 | `403` | Forbidden — роль пользователя не равна `"manager"` (`FORBIDDEN`) | Стандартный access-лог сервера приложений `[Факт]` | См. `Пример 2. Недостаточно прав доступа` ниже |
| 3 | `422` | Unprocessable Entity — некорректный формат `date_from`, `date_to` или недопустимое значение `format` (`VALIDATION_ERROR`) | Стандартный access-лог сервера приложений `[Факт]` | См. `Пример 3. Ошибка валидации параметров` ниже |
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
  "detail": "query.date_from: Input should be a valid datetime",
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

1. Проверить соответствие query-параметров `date_from`, `date_to`, `format` схеме раздела **2.1. Параметры запроса**:
   1.1. `date_from` и `date_to` — `null` либо валидные ISO 8601 `datetime`;
   1.2. `format` — `"json"` (по умолчанию) или `"xlsx"`;
   1.3. если проверка не пройдена, то сформировать ответ с кодом **422** (`Пример 3. Ошибка валидации параметров`);
   1.4. иначе сохранить нормализованные (при наличии, `ensure_utc`) значения в `НАЧАЛО_ПЕРИОДА` *(одиночное значение)*, `КОНЕЦ_ПЕРИОДА` *(одиночное значение)* и `ФОРМАТ` *(одиночное значение)* и перейти к разделу **3.3. Логика работы**.

#### 3.2.2. Дополнительная валидация

`[Отсутствует]`

### 3.3. Логика работы

1. Сформировать запросы к `romashka.orders` (сортировка `created_at DESC`) и к `romashka.restock_requests` (`status == "approved"`):
   1.1. если `НАЧАЛО_ПЕРИОДА != null`, то добавить условия `romashka.orders.created_at >= НАЧАЛО_ПЕРИОДА` и `romashka.restock_requests.updated_at >= НАЧАЛО_ПЕРИОДА`;
   1.2. если `КОНЕЦ_ПЕРИОДА != null`, то добавить условия `romashka.orders.created_at <= КОНЕЦ_ПЕРИОДА` и `romashka.restock_requests.updated_at <= КОНЕЦ_ПЕРИОДА`;
   1.3. выполнить оба запроса, сохранить результаты в `ЗАКАЗЫ[]` *(массив)* и `СОГЛАСОВАННЫЕ_ПОПОЛНЕНИЯ[]` *(массив)* и перейти к шагу **2**.
2. Инициализировать счётчики статусов `ПО_СТАТУСАМ` (`new=0`, `in_progress=0`, `ready=0`, `completed=0`, `cancelled=0`), денежные аккумуляторы `ВАЛОВАЯ_СУММА = 0.00`, `ОПЛАЧЕНО = 0.00`, `ВОЗВРАТЫ = 0.00`, `УДЕРЖАНО = 0.00` (в `Decimal`) и `СТРОКИ_ЗАКАЗОВ[]` *(массив)*. Для каждого элемента `ЗАКАЗ` из `ЗАКАЗЫ[]`:
   2.1. увеличить `ПО_СТАТУСАМ[ЗАКАЗ.status] += 1`; если `ЗАКАЗ.status != "cancelled"`, то `ВАЛОВАЯ_СУММА = q2(ВАЛОВАЯ_СУММА + Decimal(ЗАКАЗ.total_amount))`;
   2.2. обновить `ОПЛАЧЕНО = q2(ОПЛАЧЕНО + Decimal(ЗАКАЗ.paid_amount))`, `ВОЗВРАТЫ = q2(ВОЗВРАТЫ + Decimal(ЗАКАЗ.refund_amount))`, `УДЕРЖАНО = q2(УДЕРЖАНО + Decimal(ЗАКАЗ.retained_amount))` и добавить сериализованную строку заказа в `СТРОКИ_ЗАКАЗОВ[]`;
   2.3. по завершении цикла перейти к шагу **3**.
3. Вычислить расходы на пополнения и чистый денежный итог:
   3.1. `РАСХОДЫ_ПОПОЛНЕНИЙ = q2(sum(Decimal(r.total_cost) for r in СОГЛАСОВАННЫЕ_ПОПОЛНЕНИЯ[]))` *(одиночное значение)*;
   3.2. `ЧИСТЫЙ_ИТОГ = q2(ОПЛАЧЕНО - ВОЗВРАТЫ - РАСХОДЫ_ПОПОЛНЕНИЙ)` *(одиночное значение)* и перейти к шагу **4**.
4. Проверить выполнение условия такого,
   4.1. что:
      4.1.1. `ФОРМАТ == "xlsx"`
   4.2. если условие выполняется, то сгенерировать в памяти книгу Excel (листы `"Сводка"` и `"Заказы"`) и сформировать ответ с кодом **200**, заголовками `Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`, `Content-Disposition: attachment; filename="romashka_finance_report.xlsx"` и бинарным телом файла;
   4.3. иначе сформировать ответ с кодом **200** в формате JSON:
      <details>
      <summary>Маппинг параметров ответа (JSON)</summary>

      | № | name | value |
      | :--- | :--- | :--- |
      | 1 | `generated_at` | `utcnow().isoformat()` |
      | 2 | `date_from` | `НАЧАЛО_ПЕРИОДА.isoformat()` если `!= null`, иначе `null` |
      | 3 | `date_to` | `КОНЕЦ_ПЕРИОДА.isoformat()` если `!= null`, иначе `null` |
      | 4 | `summary.orders_total` | `len(ЗАКАЗЫ[])` |
      | 5 | `summary.orders_by_status` | `ПО_СТАТУСАМ` |
      | 6 | `summary.gross_orders_amount` | `float(ВАЛОВАЯ_СУММА)` |
      | 7 | `summary.total_paid` | `float(ОПЛАЧЕНО)` |
      | 8 | `summary.total_refunded` | `float(ВОЗВРАТЫ)` |
      | 9 | `summary.total_retained` | `float(УДЕРЖАНО)` |
      | 10 | `summary.restock_expenses` | `float(РАСХОДЫ_ПОПОЛНЕНИЙ)` |
      | 11 | `summary.net_cashflow` | `float(ЧИСТЫЙ_ИТОГ)` |
      | 12 | `orders[]` | `СТРОКИ_ЗАКАЗОВ[]` |

      </details>
