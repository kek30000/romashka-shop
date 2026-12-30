# `POST /api/v1/auth/password-reset/confirm`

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
> **Назначение метода:** Подтверждение одноразового 6-значного кода восстановления и установка нового пароля пользователя с контролем срока действия (`15` минут), лимита неудачных попыток (`3`) и временной блокировки (`15` минут) `[Факт]`.
> - **Реализуемые требования:** `FR-03`, `NFR-01`
> - **Сервис-владелец:** `romashka-api` (`FastAPI`, роутер `backend/app/routers/auth_account.py`) `[Факт]`
> - **URL:** `test`: `http://127.0.0.1:8000/api/v1/auth/password-reset/confirm` | `prod`: `https://romashka-shop.vercel.app/api/v1/auth/password-reset/confirm`
> - **Идемпотентность / таймауты / ретраи:** Неидемпотентный метод — при успехе код помечается использованным (`used_at`), повторный вызов возвращает `400 Bad Request` (`INVALID_RESET_CODE`); при ошибке ввода инкрементируется счётчик `attempts`, а при достижении `3` попыток устанавливается блокировка на `15` минут (`429 Too Many Requests`). Явные серверные таймауты и ретраи на уровне обработчика не заданы `[Факт]`.

---

## 2. Описание

### 2.1. Параметры запроса

| № | name | param type | required | nullable | type | description |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `email` | `body` | `+` | | `string` | Электронная почта учётной записи (формат `EmailStr`; обрезаются пробелы, приводится к нижнему регистру) `[Факт]` |
| 2 | `code` | `body` | `+` | | `string` | 6-значный код подтверждения (строго `6` символов: `min_length=6`, `max_length=6`) `[Факт]` |
| 3 | `new_password` | `body` | `+` | | `string` | Новый пароль пользователя (от `6` до `128` символов) `[Факт]` |

### 2.2. Параметры ответа

Успешный HTTP-статус: **`200 OK`** `[Факт]`.

| № | name | type | required | nullable | description |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `message` | `string` | `+` | | Подтверждение смены пароля (`"Пароль успешно обновлён"`) `[Факт]` |

### 2.3. Примеры запросов и ответов

**Запрос (`curl`):**
```bash
curl -X POST "http://127.0.0.1:8000/api/v1/auth/password-reset/confirm" \
  -H "Content-Type: application/json" \
  -d '{
    "email": "customer@example.com",
    "code": "048291",
    "new_password": "NewPassExample456!"
  }'
```

**Положительный ответ (`200 OK`):**
```json
{
  "message": "Пароль успешно обновлён"
}
```

### 2.4. Описание ошибок API

| № | http-код | описание | логирование | пример |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `400` | Bad Request — активный пользователь по `email` не найден (`INVALID_RESET_CODE`) `[Факт]` | Стандартный access-лог ASGI/FastAPI `[Факт]` | См. `Пример 1. Неверный код подтверждения` ниже |
| 2 | `400` | Bad Request — активный неиспользованный код восстановления не найден (`INVALID_RESET_CODE`) `[Факт]` | Стандартный access-лог ASGI/FastAPI `[Факт]` | См. `Пример 2. Активный код восстановления не найден` ниже |
| 3 | `400` | Bad Request — код не совпал, но лимит попыток не исчерпан (`INVALID_RESET_CODE`) `[Факт]` | Стандартный access-лог ASGI/FastAPI `[Факт]` | См. `Пример 3. Неверный код с остатком попыток` ниже |
| 4 | `400` | Bad Request — срок действия кода (`15` минут) истёк (`RESET_CODE_EXPIRED`) `[Факт]` | Стандартный access-лог ASGI/FastAPI `[Факт]` | См. `Пример 4. Срок действия кода истёк` ниже |
| 5 | `422` | Unprocessable Entity — нарушение правил схемы `PasswordResetConfirmIn` (`VALIDATION_ERROR`) `[Факт]` | Стандартный access-лог ASGI/FastAPI `[Факт]` | См. `Пример 5. Ошибка валидации входных параметров` ниже |
| 6 | `429` | Too Many Requests — действует ранее установленная блокировка (`RESET_RATE_LIMITED`) `[Факт]` | Стандартный access-лог ASGI/FastAPI `[Факт]` | См. `Пример 6. Восстановление временно заблокировано` ниже |
| 7 | `429` | Too Many Requests — исчерпан лимит попыток (`3`), установлена блокировка на `15` минут (`RESET_RATE_LIMITED`) `[Факт]` | Стандартный access-лог ASGI/FastAPI `[Факт]` | См. `Пример 7. Превышен лимит попыток ввода кода` ниже |
| 8 | `500` | Internal Server Error — непредвиденная ошибка сервера (`INTERNAL_ERROR`) `[Факт]` | Стек исключения в stderr ASGI/FastAPI `[Факт]` | См. `Пример 8. Внутренняя ошибка сервиса` ниже |

<details>
<summary>Пример 1. Неверный код подтверждения (400 Bad Request)</summary>

```json
{
  "detail": "Неверный код подтверждения",
  "error_code": "INVALID_RESET_CODE"
}
```

</details>

<details>
<summary>Пример 2. Активный код восстановления не найден (400 Bad Request)</summary>

```json
{
  "detail": "Активный код восстановления не найден",
  "error_code": "INVALID_RESET_CODE"
}
```

</details>

<details>
<summary>Пример 3. Неверный код с остатком попыток (400 Bad Request)</summary>

```json
{
  "detail": "Неверный код подтверждения. Осталось попыток: 2.",
  "error_code": "INVALID_RESET_CODE"
}
```

</details>

<details>
<summary>Пример 4. Срок действия кода истёк (400 Bad Request)</summary>

```json
{
  "detail": "Срок действия кода истёк, запросите новый",
  "error_code": "RESET_CODE_EXPIRED"
}
```

</details>

<details>
<summary>Пример 5. Ошибка валидации входных параметров (422 Unprocessable Entity)</summary>

```json
{
  "detail": "code: String should have at least 6 characters",
  "error_code": "VALIDATION_ERROR"
}
```

</details>

<details>
<summary>Пример 6. Восстановление временно заблокировано (429 Too Many Requests)</summary>

```json
{
  "detail": "Превышено количество попыток. Повторная попытка временно заблокирована.",
  "error_code": "RESET_RATE_LIMITED"
}
```

</details>

<details>
<summary>Пример 7. Превышен лимит попыток ввода кода (429 Too Many Requests)</summary>

```json
{
  "detail": "Превышен лимит попыток (3). Восстановление заблокировано на 15 мин.",
  "error_code": "RESET_RATE_LIMITED"
}
```

</details>

<details>
<summary>Пример 8. Внутренняя ошибка сервиса (500 Internal Server Error)</summary>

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

`[Отсутствует]` — публичный метод подтверждения сброса пароля `[Факт]`.

### 3.2. Валидация входных параметров

1. Проверить тело запроса по Pydantic-схеме `PasswordResetConfirmIn` (раздел **2.1. Параметры запроса**):
   1.1. проверить выполнение условия такого, что:
      1.1.1. `email` соответствует формату `EmailStr`; `code` имеет длину ровно `6` символов; `new_password` имеет длину `6..128`.
   1.2. если условие выполняется, то перейти к разделу **3.3. Логика работы**;
   1.3. иначе сформировать ответ с кодом **422** (`Пример 5. Ошибка валидации входных параметров`).

#### 3.2.2. Дополнительная валидация

`[Отсутствует]` `[Факт]`.

### 3.3. Логика работы

1. Зафиксировать текущее время UTC в локальную переменную `ТЕКУЩЕЕ_ВРЕМЯ` *(одиночное значение)*, нормализовать `email` (`trim` + нижний регистр) в `НОРМАЛИЗОВАННЫЙ_EMAIL` *(одиночное значение)* и перейти к следующему шагу.
2. Найти запись в `romashka.users` такую,
   2.1. что:
      2.1.1. `lower(romashka.users.email) == НОРМАЛИЗОВАННЫЙ_EMAIL` и `romashka.users.is_active == true`
   2.2. если запись найдена, то сохранить её в локальную переменную `ПОЛЬЗОВАТЕЛЬ` *(одиночное значение)* и перейти к шагу **3**;
   2.3. иначе сформировать ответ с кодом **400** (`Пример 1. Неверный код подтверждения`).
3. Найти последнюю неиспользованную запись в `romashka.password_reset_codes` такую,
   3.1. что:
      3.1.1. `romashka.password_reset_codes.user_id == ПОЛЬЗОВАТЕЛЬ.id` и `romashka.password_reset_codes.used_at IS NULL`, сортировка `created_at DESC`, `LIMIT 1`
   3.2. если запись найдена, то сохранить её в локальную переменную `ЗАПИСЬ_КОДА` *(одиночное значение)* и перейти к шагу **4**;
   3.3. иначе сформировать ответ с кодом **400** (`Пример 2. Активный код восстановления не найден`).
4. Проверить наличие активной блокировки:
   4.1. проверить выполнение условия такого, что:
      4.1.1. `ЗАПИСЬ_КОДА.locked_until != null` и `ЗАПИСЬ_КОДА.locked_until > ТЕКУЩЕЕ_ВРЕМЯ`
   4.2. если условие выполняется, то сформировать ответ с кодом **429** (`Пример 6. Восстановление временно заблокировано`);
   4.3. иначе перейти к шагу **5**.
5. Проверить срок действия кода:
   5.1. проверить выполнение условия такого, что:
      5.1.1. `ЗАПИСЬ_КОДА.expires_at < ТЕКУЩЕЕ_ВРЕМЯ`
   5.2. если условие выполняется, то сформировать ответ с кодом **400** (`Пример 4. Срок действия кода истёк`);
   5.3. иначе перейти к шагу **6**.
6. Проверить совпадение введённого кода с сохранённым:
   6.1. проверить выполнение условия такого, что:
      6.1.1. `ЗАПИСЬ_КОДА.code == trim(body.code)`
   6.2. если условие выполняется, то перейти к шагу **9**;
   6.3. иначе увеличить `ЗАПИСЬ_КОДА.attempts` на `1` и перейти к шагу **7**.
7. Проверить достижение лимита неудачных попыток (`settings.reset_code_max_attempts == 3`):
   7.1. проверить выполнение условия такого, что:
      7.1.1. `ЗАПИСЬ_КОДА.attempts >= 3`
   7.2. если условие выполняется, то изменить запись `ЗАПИСЬ_КОДА` в `romashka.password_reset_codes` (зафиксировать `attempts` и `locked_until = ТЕКУЩЕЕ_ВРЕМЯ + 15 мин`), выполнить `commit` и сформировать ответ с кодом **429** (`Пример 7. Превышен лимит попыток ввода кода`);
   7.3. иначе перейти к шагу **8**.
   <details>
   <summary>Маппинг полей таблицы romashka.password_reset_codes (установка блокировки)</summary>

   | № | name | value |
   | :--- | :--- | :--- |
   | 1 | `attempts` | `ЗАПИСЬ_КОДА.attempts` |
   | 2 | `locked_until` | `ТЕКУЩЕЕ_ВРЕМЯ + timedelta(minutes=15)` |

   </details>
8. Изменить запись `ЗАПИСЬ_КОДА` в `romashka.password_reset_codes` (`attempts = ЗАПИСЬ_КОДА.attempts`), выполнить `commit`, вычислить `ОСТАЛОСЬ_ПОПЫТОК = 3 - ЗАПИСЬ_КОДА.attempts` *(одиночное значение)* и сформировать ответ с кодом **400** (`Пример 3. Неверный код с остатком попыток`):
   <details>
   <summary>Маппинг полей таблицы romashka.password_reset_codes (фиксация попытки)</summary>

   | № | name | value |
   | :--- | :--- | :--- |
   | 1 | `attempts` | `ЗАПИСЬ_КОДА.attempts` |

   </details>
9. Вычислить новый криптографический хеш пароля `НОВЫЙ_ХЕШ_ПАРОЛЯ` *(одиночное значение)* (`PBKDF2-HMAC-SHA256`, `260 000` итераций, случайная 16-байтная соль), изменить запись `ПОЛЬЗОВАТЕЛЬ` в `romashka.users` и запись `ЗАПИСЬ_КОДА` в `romashka.password_reset_codes`, выполнить `commit` и перейти к следующему шагу:
   <details>
   <summary>Маппинг полей таблиц romashka.users и romashka.password_reset_codes</summary>

   | № | name | value |
   | :--- | :--- | :--- |
   | 1 | `romashka.users.password_hash` | `НОВЫЙ_ХЕШ_ПАРОЛЯ` |
   | 2 | `romashka.users.updated_at` | `ТЕКУЩЕЕ_ВРЕМЯ` |
   | 3 | `romashka.password_reset_codes.used_at` | `ТЕКУЩЕЕ_ВРЕМЯ` |

   </details>
10. Сформировать ответ с кодом **200**:
    <details>
    <summary>Маппинг параметров ответа</summary>

    | № | name | value |
    | :--- | :--- | :--- |
    | 1 | `message` | `"Пароль успешно обновлён"` |

    </details>

---

## 4. Схемы и диаграммы

<details>
<summary>Последовательность подтверждения кода и смены пароля (PlantUML)</summary>

```plantuml
@startuml
actor "Клиент" as Client
participant "romashka-api" as API
database "romashka (DB)" as DB

Client -> API: POST /api/v1/auth/password-reset/confirm {email, code, new_password}
API -> DB: SELECT * FROM users WHERE lower(email) = ? AND is_active = true
DB --> API: ПОЛЬЗОВАТЕЛЬ | null

alt Пользователь не найден
    API --> Client: 400 Bad Request (INVALID_RESET_CODE)
else Пользователь найден
    API -> DB: SELECT * FROM password_reset_codes\nWHERE user_id = ? AND used_at IS NULL ORDER BY created_at DESC LIMIT 1
    DB --> API: ЗАПИСЬ_КОДА | null

    alt Активный код не найден
        API --> Client: 400 Bad Request (INVALID_RESET_CODE)
    else locked_until > ТЕКУЩЕЕ_ВРЕМЯ
        API --> Client: 429 Too Many Requests (RESET_RATE_LIMITED)
    else expires_at < ТЕКУЩЕЕ_ВРЕМЯ
        API --> Client: 400 Bad Request (RESET_CODE_EXPIRED)
    else Код не совпал
        API -> API: attempts += 1
        alt attempts >= 3
            API -> DB: UPDATE password_reset_codes SET attempts=?, locked_until=now+15m + COMMIT
            API --> Client: 429 Too Many Requests (RESET_RATE_LIMITED)
        else attempts < 3
            API -> DB: UPDATE password_reset_codes SET attempts=? + COMMIT
            API --> Client: 400 Bad Request (INVALID_RESET_CODE, осталось попыток)
        end
    else Код совпал
        API -> API: hash_password(new_password) [PBKDF2-HMAC-SHA256]
        API -> DB: UPDATE users SET password_hash=?, updated_at=?\nUPDATE password_reset_codes SET used_at=? + COMMIT
        DB --> API: OK
        API --> Client: 200 OK {"message": "Пароль успешно обновлён"}
    end
end
@enduml
```

</details>
