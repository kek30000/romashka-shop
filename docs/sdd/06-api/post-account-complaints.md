# `POST /api/v1/account/complaints`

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

</details>

---

## 1. Общая информация

> [!NOTE]
> **Назначение метода:** Подача жалобы или обращения от текущего авторизованного пользователя на объявление (`product`) или сотрудника (`staff`) с присвоением статуса `new` и отправкой уведомления всем активным управляющим (`manager`) `[Факт]`.
> - **Реализуемые требования:** `FR-09`
> - **Сервис-владелец:** `romashka-api` (`FastAPI`, роутер `backend/app/routers/auth_account.py`) `[Факт]`
> - **URL:** `test`: `http://127.0.0.1:8000/api/v1/account/complaints` | `prod`: `https://romashka-shop.vercel.app/api/v1/account/complaints`
> - **Идемпотентность / таймауты / ретраи:** Неидемпотентный метод — каждый успешный вызов создаёт новую запись в `romashka.complaints` и уведомления для управляющих. Явные серверные таймауты и ретраи на уровне обработчика не заданы `[Факт]`.

---

## 2. Описание

### 2.1. Параметры запроса

| № | name | param type | required | nullable | type | description |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `Authorization` | `header` | `+` | | `string` | Заголовок авторизации формата `Bearer <SYNTHETIC_JWT_TOKEN>` `[Факт]` |
| 2 | `target_type` | `body` | `+` | | `string` | Объект жалобы (`Enum: "product", "staff"`) `[Факт]` |
| 3 | `product_id` | `body` | | `+` | `integer` | Идентификатор объявления (учитывается только при `target_type = "product"`; при `target_type = "staff"` принудительно сохраняется `null`) `[Факт]` |
| 4 | `reason` | `body` | `+` | | `string` | Краткая причина жалобы (`3..120` символов; обрезаются крайние пробелы) `[Факт]` |
| 5 | `description` | `body` | `+` | | `string` | Подробное описание обращения (`5..2000` символов; обрезаются крайние пробелы) `[Факт]` |
| 6 | `photo_url` | `body` | | `+` | `string` | Ссылка на прикреплённое фото (до `500` символов; при пустом значении сохраняется `null`) `[Факт]` |

### 2.2. Параметры ответа

Успешный HTTP-статус: **`201 Created`** `[Факт]`.

| № | name | type | required | nullable | description |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `id` | `integer` | `+` | | Идентификатор созданной жалобы `[Факт]` |
| 2 | `user_id` | `integer` | `+` | | Идентификатор автора `[Факт]` |
| 3 | `author_name` | `string` | `+` | | Имя автора (`users.first_name`) `[Факт]` |
| 4 | `target_type` | `string` | `+` | | Объект жалобы (`Enum: "product", "staff"`) `[Факт]` |
| 5 | `product_id` | `integer` | `+` | `+` | Идентификатор товара или `null` `[Факт]` |
| 6 | `product_title` | `string` | `+` | `+` | Название товара или `null` `[Факт]` |
| 7 | `reason` | `string` | `+` | | Причина жалобы `[Факт]` |
| 8 | `description` | `string` | `+` | | Подробное описание `[Факт]` |
| 9 | `photo_url` | `string` | `+` | `+` | Ссылка на фото или `null` `[Факт]` |
| 10 | `status` | `string` | `+` | | Начальный статус жалобы (всегда `"new"`) `[Факт]` |
| 11 | `manager_comment` | `string` | `+` | `+` | Комментарий управляющего (при создании `null`) `[Факт]` |
| 12 | `created_at` | `string` | `+` | | Дата создания (ISO 8601 UTC) `[Факт]` |
| 13 | `updated_at` | `string` | `+` | | Дата обновления (ISO 8601 UTC) `[Факт]` |

### 2.3. Примеры запросов и ответов

**Запрос (`curl`):**
```bash
curl -X POST "http://127.0.0.1:8000/api/v1/account/complaints" \
  -H "Authorization: Bearer <SYNTHETIC_JWT_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "target_type": "product",
    "product_id": 1,
    "reason": "Несоответствие описания",
    "description": "В карточке товара указан состав, который не соответствует фотографии.",
    "photo_url": null
  }'
```

**Положительный ответ (`201 Created`):**
```json
{
  "id": 4,
  "user_id": 15,
  "author_name": "Анна",
  "target_type": "product",
  "product_id": 1,
  "product_title": "Букет «Утренняя роса»",
  "reason": "Несоответствие описания",
  "description": "В карточке товара указан состав, который не соответствует фотографии.",
  "photo_url": null,
  "status": "new",
  "manager_comment": null,
  "created_at": "2026-12-30T12:20:00Z",
  "updated_at": "2026-12-30T12:20:00Z"
}
```

### 2.4. Описание ошибок API

| № | http-код | описание | логирование | пример |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `401` | Unauthorized — отсутствует или невалиден JWT, либо пользователь неактивен (`UNAUTHORIZED`) `[Факт]` | Стандартный access-лог ASGI/FastAPI `[Факт]` | См. `Пример 1. Ошибка авторизации` ниже |
| 2 | `404` | Not Found — при `target_type = "product"` и переданном `product_id` объявление не найдено в `romashka.products` (`NOT_FOUND`) `[Факт]` | Стандартный access-лог ASGI/FastAPI `[Факт]` | См. `Пример 2. Указанное объявление не найдено` ниже |
| 3 | `422` | Unprocessable Entity — нарушение правил схемы `ComplaintCreateIn` (`VALIDATION_ERROR`) `[Факт]` | Стандартный access-лог ASGI/FastAPI `[Факт]` | См. `Пример 3. Ошибка валидации входных параметров` ниже |
| 4 | `500` | Internal Server Error — непредвиденная ошибка сервера (`INTERNAL_ERROR`) `[Факт]` | Стек исключения в stderr ASGI/FastAPI `[Факт]` | См. `Пример 4. Внутренняя ошибка сервиса` ниже |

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
<summary>Пример 2. Указанное объявление не найдено (404 Not Found)</summary>

```json
{
  "detail": "Указанное объявление не найдено",
  "error_code": "NOT_FOUND"
}
```

</details>

<details>
<summary>Пример 3. Ошибка валидации входных параметров (422 Unprocessable Entity)</summary>

```json
{
  "detail": "target_type: Input should be 'product' or 'staff'",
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

1. Проверить тело запроса по Pydantic-схеме `ComplaintCreateIn` (раздел **2.1. Параметры запроса**):
   1.1. проверить выполнение условия такого, что:
      1.1.1. `target_type IN ("product", "staff")`; `product_id` (если не `null`) — целое число; `reason` имеет длину `3..120`; `description` имеет длину `5..2000`; `photo_url` (если не `null`) не длиннее `500`.
   1.2. если условие выполняется, то перейти к разделу **3.3. Логика работы**;
   1.3. иначе сформировать ответ с кодом **422** (`Пример 3. Ошибка валидации входных параметров`).

#### 3.2.2. Дополнительная валидация

`[Отсутствует]` `[Факт]`.

### 3.3. Логика работы

1. Проверить необходимость проверки существования товара:
   1.1. проверить выполнение условия такого, что:
      1.1.1. `body.target_type == "product"` и `body.product_id != null`
   1.2. если условие выполняется, то перейти к шагу **2**;
   1.3. иначе перейти к шагу **3**.
2. Найти запись в `romashka.products` такую,
   2.1. что:
      2.1.1. `romashka.products.id == body.product_id`
   2.2. если запись найдена, то перейти к шагу **3**;
   2.3. иначе сформировать ответ с кодом **404** (`Пример 2. Указанное объявление не найдено`).
3. Зафиксировать `ТЕКУЩЕЕ_ВРЕМЯ` *(одиночное значение)* (`utcnow()`), добавить запись в `romashka.complaints`, выполнить `flush`, сохранить созданную запись в `ЖАЛОБА` *(одиночное значение)* и перейти к шагу **4**:
   <details>
   <summary>Маппинг полей таблицы romashka.complaints</summary>

   | № | name | value |
   | :--- | :--- | :--- |
   | 1 | `user_id` | `ТЕКУЩИЙ_ПОЛЬЗОВАТЕЛЬ.id` |
   | 2 | `target_type` | `body.target_type` |
   | 3 | `product_id` | `body.product_id`, если `body.target_type == "product"`, иначе `null` |
   | 4 | `reason` | `trim(body.reason)` |
   | 5 | `description` | `trim(body.description)` |
   | 6 | `photo_url` | `trim(body.photo_url)`, если передано непустое значение, иначе `null` |
   | 7 | `status` | `"new"` |
   | 8 | `created_at` | `ТЕКУЩЕЕ_ВРЕМЯ` |
   | 9 | `updated_at` | `ТЕКУЩЕЕ_ВРЕМЯ` |

   </details>
4. Найти всех активных управляющих в `romashka.users` (`role == "manager"` и `is_active == true`) в локальную переменную `МЕНЕДЖЕРЫ[]` *(массив)* и для каждого проверить настройку `complaint_update` в `romashka.notification_preferences`:
   4.1. если запись в `romashka.notification_preferences` для данного сотрудника отсутствует или имеет `enabled == true`, то добавить запись в `romashka.notifications`;
   4.2. иначе пропустить создание уведомления для данного сотрудника.
   После обработки всех элементов `МЕНЕДЖЕРЫ[]` перейти к шагу **5**.
   <details>
   <summary>Маппинг полей таблицы romashka.notifications (для каждого управляющего)</summary>

   | № | name | value |
   | :--- | :--- | :--- |
   | 1 | `user_id` | `МЕНЕДЖЕР.id` |
   | 2 | `notification_type` | `"complaint_update"` |
   | 3 | `title` | `"Новое обращение / жалоба"` |
   | 4 | `message` | `"Покупатель " + ТЕКУЩИЙ_ПОЛЬЗОВАТЕЛЬ.first_name + " подал обращение: " + ЖАЛОБА.reason + "."` |
   | 5 | `is_read` | `false` |
   | 6 | `related_entity_type` | `"complaint"` |
   | 7 | `related_entity_id` | `ЖАЛОБА.id` |
   | 8 | `created_at` | Текущее время UTC (`utcnow()`) |

   </details>
5. Зафиксировать транзакцию БД (`commit`), обновить поля `ЖАЛОБА` (`refresh`), подгрузить `product_title` (если `ЖАЛОБА.product_id != null`) и сформировать ответ с кодом **201** (`serialize_complaint`):
   <details>
   <summary>Маппинг параметров ответа</summary>

   | № | name | value |
   | :--- | :--- | :--- |
   | 1 | `id` | `ЖАЛОБА.id` |
   | 2 | `user_id` | `ЖАЛОБА.user_id` |
   | 3 | `author_name` | `ТЕКУЩИЙ_ПОЛЬЗОВАТЕЛЬ.first_name` |
   | 4 | `target_type` | `ЖАЛОБА.target_type` |
   | 5 | `product_id` | `ЖАЛОБА.product_id` |
   | 6 | `product_title` | `ТОВАР.title`, если `product_id != null` и товар найден, иначе `null` |
   | 7 | `reason` | `ЖАЛОБА.reason` |
   | 8 | `description` | `ЖАЛОБА.description` |
   | 9 | `photo_url` | `ЖАЛОБА.photo_url` |
   | 10 | `status` | `ЖАЛОБА.status` (`"new"`) |
   | 11 | `manager_comment` | `ЖАЛОБА.manager_comment` (`null`) |
   | 12 | `created_at` | `ensure_utc(ЖАЛОБА.created_at)` |
   | 13 | `updated_at` | `ensure_utc(ЖАЛОБА.updated_at)` |

   </details>
