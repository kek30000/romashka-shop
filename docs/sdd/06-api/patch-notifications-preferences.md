# `PATCH /api/v1/notifications/preferences`

- **Метки:** `service=romashka-api`, `method=PATCH`, `type=method`, `auth=identity`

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
> **Назначение метода:** Частичное или полное обновление (`upsert`) персональных настроек включения/выключения типов уведомлений текущего авторизованного пользователя с возвратом полного актуального списка всех `7` настроек `[Факт]`.
> - **Реализуемые требования:** `FR-14`
> - **Сервис-владелец:** `romashka-api` (`FastAPI`, роутер `backend/app/routers/auth_account.py`) `[Факт]`
> - **URL:** `test`: `http://127.0.0.1:8000/api/v1/notifications/preferences` | `prod`: `https://romashka-shop.vercel.app/api/v1/notifications/preferences`
> - **Идемпотентность / таймауты / ретраи:** Идемпотентный метод — повторная отправка тех же пар `(notification_type, enabled)` приводит БД к идентичному состоянию (в таблице `romashka.notification_preferences` действует `UNIQUE(user_id, notification_type)`). Явные серверные таймауты и ретраи на уровне обработчика не заданы `[Факт]`.

---

## 2. Описание

### 2.1. Параметры запроса

| № | name | param type | required | nullable | type | description |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `Authorization` | `header` | `+` | | `string` | Заголовок авторизации формата `Bearer <SYNTHETIC_JWT_TOKEN>` `[Факт]` |
| 2 | `preferences` | `body` | `+` | | `array` | Массив обновляемых настроек уведомлений (допускается пустой массив `[]`, в этом случае изменения в БД не вносятся) `[Факт]` |
| 2.1 | `preferences[].notification_type` | `body` | `+` | | `string` | Тип уведомления (`Enum: "order_status", "new_order", "low_stock", "restock_request", "complaint_update", "review_reminder", "promo_news"`) `[Факт]` |
| 2.2 | `preferences[].enabled` | `body` | `+` | | `boolean` | Новое состояние подписки (`true` — включено, `false` — выключено) `[Факт]` |

### 2.2. Параметры ответа

Успешный HTTP-статус: **`200 OK`** `[Факт]`. Корневым элементом ответа является JSON-массив из всех `7` объектов `NotificationPrefItem` (аналогично `GET /api/v1/notifications/preferences`).

| № | name | type | required | nullable | description |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `[]` | `array` | `+` | | Актуальный список настроек по всем `7` типам уведомлений (`NotificationPrefItem`) `[Факт]` |
| 1.1 | `[].notification_type` | `string` | `+` | | Тип уведомления (`Enum: "order_status", "new_order", "low_stock", "restock_request", "complaint_update", "review_reminder", "promo_news"`) `[Факт]` |
| 1.2 | `[].enabled` | `boolean` | `+` | | Актуальный признак активности уведомления данного типа `[Факт]` |

### 2.3. Примеры запросов и ответов

**Запрос (`curl`):**
```bash
curl -X PATCH "http://127.0.0.1:8000/api/v1/notifications/preferences" \
  -H "Authorization: Bearer <SYNTHETIC_JWT_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "preferences": [
      { "notification_type": "promo_news", "enabled": false },
      { "notification_type": "order_status", "enabled": true }
    ]
  }'
```

**Положительный ответ (`200 OK`):**
```json
[
  { "notification_type": "order_status", "enabled": true },
  { "notification_type": "new_order", "enabled": true },
  { "notification_type": "low_stock", "enabled": true },
  { "notification_type": "restock_request", "enabled": true },
  { "notification_type": "complaint_update", "enabled": true },
  { "notification_type": "review_reminder", "enabled": true },
  { "notification_type": "promo_news", "enabled": false }
]
```

### 2.4. Описание ошибок API

| № | http-код | описание | логирование | пример |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `401` | Unauthorized — отсутствует или невалиден JWT, либо пользователь неактивен (`UNAUTHORIZED`) `[Факт]` | Стандартный access-лог ASGI/FastAPI `[Факт]` | См. `Пример 1. Ошибка авторизации` ниже |
| 2 | `422` | Unprocessable Entity — нарушение правил схемы `NotificationPrefsUpdateIn` (например, неизвестный `notification_type` или небулево `enabled`) (`VALIDATION_ERROR`) `[Факт]` | Стандартный access-лог ASGI/FastAPI `[Факт]` | См. `Пример 2. Ошибка валидации входных параметров` ниже |
| 3 | `500` | Internal Server Error — непредвиденная ошибка сервера (`INTERNAL_ERROR`) `[Факт]` | Стек исключения в stderr ASGI/FastAPI `[Факт]` | См. `Пример 3. Внутренняя ошибка сервиса` ниже |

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
<summary>Пример 2. Ошибка валидации входных параметров (422 Unprocessable Entity)</summary>

```json
{
  "detail": "preferences.0.notification_type: Input should be 'order_status', 'new_order', 'low_stock', 'restock_request', 'complaint_update', 'review_reminder' or 'promo_news'",
  "error_code": "VALIDATION_ERROR"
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

1. Проверить тело запроса по Pydantic-схеме `NotificationPrefsUpdateIn` (раздел **2.1. Параметры запроса**):
   1.1. проверить выполнение условия такого, что:
      1.1.1. `preferences` является массивом объектов, каждый элемент содержит `notification_type` из допустимого `Enum` и булево значение `enabled`.
   1.2. если условие выполняется, то перейти к разделу **3.3. Логика работы**;
   1.3. иначе сформировать ответ с кодом **422** (`Пример 2. Ошибка валидации входных параметров`).

#### 3.2.2. Дополнительная валидация

`[Отсутствует]` `[Факт]`.

### 3.3. Логика работы

1. Проверить наличие элементов в массиве `body.preferences`:
   1.1. если массив не пуст, то для каждого элемента `ЭЛЕМЕНТ` *(одиночное значение)* выполнить шаги **2**–**3**, после завершения обхода перейти к шагу **4**;
   1.2. иначе перейти к шагу **4**.
2. Найти запись в `romashka.notification_preferences` такую,
   2.1. что:
      2.1.1. `romashka.notification_preferences.user_id == ТЕКУЩИЙ_ПОЛЬЗОВАТЕЛЬ.id` и `romashka.notification_preferences.notification_type == ЭЛЕМЕНТ.notification_type`
   2.2. если запись найдена, то изменить её поле `enabled = ЭЛЕМЕНТ.enabled` в `romashka.notification_preferences` и перейти к следующему элементу цикла;
   2.3. иначе перейти к шагу **3**.
   <details>
   <summary>Маппинг полей таблицы romashka.notification_preferences (обновление)</summary>

   | № | name | value |
   | :--- | :--- | :--- |
   | 1 | `enabled` | `ЭЛЕМЕНТ.enabled` |

   </details>
3. Добавить новую запись в `romashka.notification_preferences` и перейти к следующему элементу цикла:
   <details>
   <summary>Маппинг полей таблицы romashka.notification_preferences (вставка)</summary>

   | № | name | value |
   | :--- | :--- | :--- |
   | 1 | `user_id` | `ТЕКУЩИЙ_ПОЛЬЗОВАТЕЛЬ.id` |
   | 2 | `notification_type` | `ЭЛЕМЕНТ.notification_type` |
   | 3 | `enabled` | `ЭЛЕМЕНТ.enabled` |

   </details>
4. Зафиксировать транзакцию БД (`commit`), выполнить вызов внутренней логики `[GET /api/v1/notifications/preferences](./get-notifications-preferences.md)` для чтения всех `7` актуальных настроек в локальную переменную `НАСТРОЙКИ[]` *(массив)* и перейти к следующему шагу.
5. Сформировать ответ с кодом **200**:
   <details>
   <summary>Маппинг параметров ответа</summary>

   | № | name | value |
   | :--- | :--- | :--- |
   | 1 | `[].notification_type` | `НАСТРОЙКА.notification_type` |
   | 2 | `[].enabled` | `НАСТРОЙКА.enabled` |

   </details>
