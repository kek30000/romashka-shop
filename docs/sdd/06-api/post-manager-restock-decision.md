# `POST /api/v1/manager/restock-requests/{request_id}/decision`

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
> **Назначение метода:** Принятие решения управляющим по заявке на пополнение остатков в статусе `pending`: согласование (`approved` с генерацией накладной и атомарным увеличением `stock_qty`), возврат на доработку (`needs_revision`) или отклонение (`rejected`), а также уведомление автора заявки `[Факт]`.
> - **Реализуемые требования:** `FR-04`, `FR-11`, `FR-14`, `NFR-01`, `NFR-02`, `NFR-04`, `NFR-05` `[Требование]`
> - **Сервис-владелец:** `romashka-api` (`backend/app/routers/staff.py`) `[Факт]`
> - **URL:** `test`: `http://127.0.0.1:8000/api/v1/manager/restock-requests/{request_id}/decision` | `prod`: `https://romashka-shop.vercel.app/api/v1/manager/restock-requests/{request_id}/decision` `[Факт]`
> - **Идемпотентность / таймауты / ретраи:** Метод не идемпотентен: повторное принятие решения по заявке, уже вышедшей из статуса `pending`, отклоняется с `409 Conflict` (`INVALID_STATUS_TRANSITION`). Все изменения фиксируются в одной транзакции. Прикладные таймауты и ретраи на уровне роутера не заданы `[Факт]`; целевое время отклика API — до 2 с (`NFR-05`) `[Требование]`.

---

## 2. Описание

### 2.1. Параметры запроса

| № | name | param type | required | nullable | type | description |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `Authorization` | `header` | `+` | | `string` | Заголовок авторизации в формате `Bearer <SYNTHETIC_JWT_TOKEN>` (JWT `HS256`, строго роль `manager`) `[Факт]` |
| 2 | `request_id` | `path` | `+` | | `integer` | Идентификатор заявки в `romashka.restock_requests` `[Факт]` |
| 3 | `decision` | `body` | `+` | | `string` | Решение управляющего (`Enum: "approved", "needs_revision", "rejected"`) `[Факт]` |
| 4 | `comment` | `body` | | `+` | `string` | Комментарий к решению (макс. `500` символов). **Обязателен при `decision IN ("needs_revision", "rejected")`**: после `strip()` длина не менее `3` символов `[Факт]` |

### 2.2. Параметры ответа

Положительный ответ (`200 OK`) — обновлённый объект заявки на пополнение (`RestockOut`) `[Факт]`.

| № | name | type | required | nullable | description |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `id` | `integer` | `+` | | Идентификатор заявки `[Факт]` |
| 2 | `product_id` | `integer` | `+` | | Идентификатор товара `[Факт]` |
| 3 | `product_title` | `string` | `+` | | Наименование товара `[Факт]` |
| 4 | `current_stock_qty` | `integer` | `+` | | Актуальный остаток товара (при `approved` — увеличенный на `quantity`) `[Факт]` |
| 5 | `requested_by` | `integer` | `+` | | Идентификатор автора заявки `[Факт]` |
| 6 | `requested_by_name` | `string` | `+` | | Имя автора заявки `[Факт]` |
| 7 | `approved_by` | `integer` | `+` | `+` | Идентификатор управляющего, принявшего решение `[Факт]` |
| 8 | `quantity` | `integer` | `+` | | Количество единиц в заявке `[Факт]` |
| 9 | `total_cost` | `number` | `+` | | Стоимость партии (`RUB`) `[Факт]` |
| 10 | `comment` | `string` | `+` | `+` | Исходный комментарий флориста или `null` `[Факт]` |
| 11 | `status` | `string` | `+` | | Итоговый статус (`"approved"`, `"needs_revision"` или `"rejected"`) `[Факт]` |
| 12 | `decision_comment` | `string` | `+` | `+` | Комментарий управляющего или `null` `[Факт]` |
| 13 | `invoice_number` | `string` | `+` | `+` | Сгенерированный номер накладной (`"INV-YYYYMMDD-NNNN-XXXX"`) при `approved`, иначе `null` `[Факт]` |
| 14 | `created_at` | `string` | `+` | | Дата и время создания (ISO 8601, UTC) `[Факт]` |
| 15 | `updated_at` | `string` | `+` | | Дата и время принятия решения (ISO 8601, UTC) `[Факт]` |

### 2.3. Примеры запросов и ответов *(строго синтетические данные!)*

**Запрос (`curl`):**
```bash
curl -X POST "http://127.0.0.1:8000/api/v1/manager/restock-requests/8/decision" \
  -H "Authorization: Bearer <SYNTHETIC_JWT_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "decision": "approved",
    "comment": "Поставка согласована, накладная оформлена"
  }'
```

**Положительный ответ (`200 OK`):**
```json
{
  "id": 8,
  "product_id": 4,
  "product_title": "Роза белая (поштучно)",
  "current_stock_qty": 52,
  "requested_by": 2,
  "requested_by_name": "Мария",
  "approved_by": 1,
  "quantity": 50,
  "total_cost": 4500.0,
  "comment": "Плановая закупка белых роз",
  "status": "approved",
  "decision_comment": "Поставка согласована, накладная оформлена",
  "invoice_number": "INV-20261230-0008-A1B2",
  "created_at": "2026-12-30T10:00:00Z",
  "updated_at": "2026-12-30T10:20:00Z"
}
```

### 2.4. Описание ошибок API

| № | http-код | описание | логирование | пример |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `401` | Unauthorized — отсутствует, невалиден или истёк JWT либо пользователь неактивен (`UNAUTHORIZED`) | Стандартный access-лог сервера приложений `[Факт]` | См. `Пример 1. Ошибка авторизации` ниже |
| 2 | `403` | Forbidden — роль пользователя не равна `"manager"` (`FORBIDDEN`) | Стандартный access-лог сервера приложений `[Факт]` | См. `Пример 2. Недостаточно прав доступа` ниже |
| 3 | `404` | Not Found — заявка с указанным `request_id` не найдена (`NOT_FOUND`) | Стандартный access-лог сервера приложений `[Факт]` | См. `Пример 3. Заявка не найдена` ниже |
| 4 | `409` | Conflict — по заявке уже принято решение (`status != "pending"`) (`INVALID_STATUS_TRANSITION`) | Стандартный access-лог сервера приложений `[Факт]` | См. `Пример 4. Решение по заявке уже принято` ниже |
| 5 | `422` | Unprocessable Entity — невалидный `decision` либо отсутствует комментарий при `needs_revision`/`rejected` (`VALIDATION_ERROR`) | Стандартный access-лог сервера приложений `[Факт]` | См. `Пример 5. Ошибка валидации параметров` ниже |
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
<summary>Пример 3. Заявка не найдена (404 Not Found)</summary>

```json
{
  "detail": "Заявка не найдена",
  "error_code": "NOT_FOUND"
}
```

</details>

<details>
<summary>Пример 4. Решение по заявке уже принято (409 Conflict)</summary>

```json
{
  "detail": "Решение уже принято по этой заявке",
  "error_code": "INVALID_STATUS_TRANSITION"
}
```

</details>

<details>
<summary>Пример 5. Ошибка валидации параметров (422 Unprocessable Entity)</summary>

```json
{
  "detail": "Value error, При возврате на доработку или отклонении укажите комментарий (от 3 символов)",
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
   3.2. если запись найдена, то сохранить её в локальную переменную `УПРАВЛЯЮЩИЙ` *(одиночное значение)* и перейти к шагу **4**;
   3.3. иначе сформировать ответ с кодом **401** (`Пример 1. Ошибка авторизации`).
4. Проверить выполнение условия такого,
   4.1. что:
      4.1.1. `УПРАВЛЯЮЩИЙ.role == "manager"`
   4.2. если условие выполняется, то перейти к разделу **3.2. Валидация входных параметров**;
   4.3. иначе сформировать ответ с кодом **403** (`Пример 2. Недостаточно прав доступа`).

### 3.2. Валидация входных параметров

1. Проверить соответствие параметров `request_id`, `decision`, `comment` схеме `RestockDecisionIn` (раздел **2.1. Параметры запроса**):
   1.1. `request_id` — целое число;
   1.2. `decision` — одно из `"approved"`, `"needs_revision"`, `"rejected"`;
   1.3. `comment` — `null` либо строка длиной до `500` символов;
   1.4. если проверка не пройдена, то сформировать ответ с кодом **422** (`Пример 5. Ошибка валидации параметров`);
   1.5. иначе — перейти к шагу **2**.
2. Проверить выполнение условия такого,
   2.1. что:
      2.1.1. `decision IN ("needs_revision", "rejected")` и (`comment == null` или `len(comment.strip()) < 3`)
   2.2. если условие выполняется, то сформировать ответ с кодом **422** (`Пример 5. Ошибка валидации параметров`);
   2.3. иначе — перейти к разделу **3.3. Логика работы**.

#### 3.2.2. Дополнительная валидация

`[Отсутствует]`

### 3.3. Логика работы

1. Найти запись в `romashka.restock_requests` такую,
   1.1. что:
      1.1.1. `romashka.restock_requests.id == request_id`
   1.2. если запись найдена, то сохранить её в локальную переменную `ЗАЯВКА` *(одиночное значение)* и перейти к шагу **2**;
   1.3. иначе сформировать ответ с кодом **404** (`Пример 3. Заявка не найдена`).
2. Проверить выполнение условия такого,
   2.1. что:
      2.1.1. `ЗАЯВКА.status == "pending"`
   2.2. если условие выполняется, то сохранить `utcnow()` в локальную переменную `ТЕКУЩЕЕ_ВРЕМЯ` *(одиночное значение)* и перейти к шагу **3**;
   2.3. иначе сформировать ответ с кодом **409** (`Пример 4. Решение по заявке уже принято`).
3. Изменить запись `ЗАЯВКА` в `romashka.restock_requests` и найти связанную запись `ТОВАР` *(одиночное значение или `null`)* в `romashka.products` по `id == ЗАЯВКА.product_id`:
   <details>
   <summary>Маппинг полей таблицы romashka.restock_requests (базовые поля решения)</summary>

   | № | name | value |
   | :--- | :--- | :--- |
   | 1 | `status` | `decision` |
   | 2 | `approved_by` | `УПРАВЛЯЮЩИЙ.id` |
   | 3 | `decision_comment` | `comment.strip()` если `comment != null` и не пуста, иначе `null` |
   | 4 | `updated_at` | `ТЕКУЩЕЕ_ВРЕМЯ` |

   </details>
   3.1. если `decision == "approved"`, то сгенерировать `НОМЕР_НАКЛАДНОЙ = "INV-<YYYYMMDD>-<ЗАЯВКА.id:04d>-<4_HEX_UPPER>"` *(одиночное значение)*, записать `ЗАЯВКА.invoice_number = НОМЕР_НАКЛАДНОЙ`, при `ТОВАР != null` увеличить `romashka.products.stock_qty = ТОВАР.stock_qty + ЗАЯВКА.quantity` и `updated_at = ТЕКУЩЕЕ_ВРЕМЯ`, сформировать `ТЕКСТ_УВЕДОМЛЕНИЯ = "Заявка #<id> («<title>», +<qty> шт.) согласована. Накладная <НОМЕР_НАКЛАДНОЙ>."` *(одиночное значение)* и перейти к шагу **4**;
   3.2. если `decision == "needs_revision"`, то сформировать `ТЕКСТ_УВЕДОМЛЕНИЯ = "Заявка #<id> возвращена на доработку: <decision_comment>."` *(одиночное значение)* и перейти к шагу **4**;
   3.3. иначе (`decision == "rejected"`) сформировать `ТЕКСТ_УВЕДОМЛЕНИЯ = "Заявка #<id> отклонена: <decision_comment>."` *(одиночное значение)* и перейти к шагу **4**.
4. Проверить настройку `romashka.notification_preferences` для `(ЗАЯВКА.requested_by, "restock_request")`:
   4.1. если запись отсутствует либо `enabled == true`, то добавить запись в `romashka.notifications` и перейти к шагу **5**;
      <details>
      <summary>Маппинг полей таблицы romashka.notifications</summary>

      | № | name | value |
      | :--- | :--- | :--- |
      | 1 | `user_id` | `ЗАЯВКА.requested_by` |
      | 2 | `notification_type` | `"restock_request"` |
      | 3 | `title` | `"Решение по заявке на пополнение #<ЗАЯВКА.id>"` |
      | 4 | `message` | `ТЕКСТ_УВЕДОМЛЕНИЯ` |
      | 5 | `is_read` | `false` |
      | 6 | `related_entity_type` | `"restock"` |
      | 7 | `related_entity_id` | `ЗАЯВКА.id` |
      | 8 | `created_at` | `utcnow()` |

      </details>
   4.2. иначе перейти к шагу **5**.
5. Зафиксировать транзакцию БД (`commit`), обновить `ЗАЯВКА` (`refresh`), загрузить `romashka.products` и `romashka.users` для сериализации и сформировать ответ с кодом **200**:
   <details>
   <summary>Маппинг параметров ответа</summary>

   | № | name | value |
   | :--- | :--- | :--- |
   | 1 | `id` .. `updated_at` | Поля обновлённой `ЗАЯВКА` с `product_title`, актуальным `current_stock_qty`, `requested_by_name`, `invoice_number`, `decision_comment` и датами в UTC |

   </details>

---

## 4. Схемы и диаграммы

<details>
<summary>Диаграмма последовательности принятия решения по заявке на пополнение (PlantUML)</summary>

```plantuml
@startuml
actor "Управляющий" as Manager
participant "romashka-api\n(POST /manager/restock-requests/{id}/decision)" as API
database "PostgreSQL\n(romashka)" as DB

Manager -> API: POST /api/v1/manager/restock-requests/{request_id}/decision\nAuthorization: Bearer <JWT>\n{decision, comment}
API -> API: Проверка JWT HS256 и роли == "manager"
API -> API: Валидация RestockDecisionIn\n(при needs_revision/rejected comment >= 3 симв.)
API -> DB: SELECT * FROM restock_requests WHERE id = request_id
alt Заявка не найдена
  DB --> API: null
  API --> Manager: 404 NOT_FOUND
else Заявка найдена
  DB --> API: req
  alt req.status != "pending"
    API --> Manager: 409 INVALID_STATUS_TRANSITION
  else req.status == "pending"
    API -> DB: UPDATE restock_requests SET status=decision, approved_by, decision_comment, updated_at
    API -> DB: SELECT * FROM products WHERE id = req.product_id
    DB --> API: prod
    alt decision == "approved"
      API -> API: Генерация invoice_number = INV-YYYYMMDD-NNNN-XXXX
      API -> DB: UPDATE restock_requests SET invoice_number
      opt prod != null
        API -> DB: UPDATE products SET stock_qty = stock_qty + req.quantity, updated_at
      end
    else decision == "needs_revision" или "rejected"
      API -> API: Формирование текста уведомления с decision_comment
    end
    API -> DB: SELECT notification_preferences & INSERT INTO notifications\n(user_id=req.requested_by, type='restock_request')
    API -> DB: COMMIT & refresh(req)
    DB --> API: updated req
    API --> Manager: 200 OK (RestockOut)
  end
end
@enduml
```

</details>
