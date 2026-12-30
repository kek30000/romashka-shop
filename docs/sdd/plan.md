# Технический план реализации (`plan.md`) — Цветочный магазин «Ромашка» (MVP)

- **Основание:** утверждённая спецификация (`INDEX.md` + `01`–`04`, `05-frontend/`, `06-api/`, `07-db/`, версия `v2.0` от `2026-12-30`) + `review.md` (`PASS`)
- **Домен:** `pet-project / e-commerce (цветочный магазин «Ромашка»)`

---

## 1. Обзор изменений и затронутые компоненты

- **Репозиторий:** `D:\pet-projects\romashka\` (монорепозиторий: `backend/`, `api/`, `frontend/`, `docs/sdd/`).
- **БД / миграции (`07-db/romashka.md` и 15 документов таблиц):** `PostgreSQL 15+`, ORM `SQLAlchemy 2.0`, миграции `Alembic` (`0001_initial_schema.py` — 15 таблиц + индексы + `CHECK`-ограничения), идемпотентный `seed.py` с синтетическими данными витрины и приватными учётными записями `florist` и `manager` (пароли задаются через переменные окружения с безопасными локальными значениями для dev).
- **REST API (`06-api/`, 56 отдельных документов методов):** `Python 3.12` + `FastAPI` + `Pydantic v2` + `openpyxl` (генерация `.xlsx`) + `PyJWT` (JWT HS256) + `hashlib.pbkdf2_hmac` (без хрупких нативных C-зависимостей на Windows/Vercel).
- **Фронтенд (`05-frontend/`, 14 отдельных документов экранов и блоков):** `React 19 + TypeScript + Vite + Tailwind CSS + React Router + Lucide Icons` (mobile-first, адаптивная вёрстка, русский интерфейс, локальные оптимизированные WebP/JPEG/SVG изображения в `frontend/public/images/`).
- **Деплой (бесплатный PaaS):**
  - Единый проект на **Vercel Services** (регион `arn1`): `frontend/dist` раздаётся через CDN, запросы `/api/*` маршрутизируются на Python Serverless ASGI entrypoint `api/index.py`.
  - Управляемый **PostgreSQL**: **Supabase** (`eu-north-1`, Transaction Pooler порт `6543`, `prepare_threshold=None`).

---

## 2. Архитектурные решения и альтернативы

| Решение | Вариант А | Вариант Б | Выбор и обоснование |
| :--- | :--- | :--- | :--- |
| **Деплой бэкенда + фронта** | **Vercel (единый проект: SPA + FastAPI serverless)** — без CORS-проблем, быстрый старт, доступен из сети пользователя | **Render + Vercel** — классический контейнер, но `render.com` недоступен из сети пользователя (таймаут) и имеет 50 с cold start | **Вариант А (`Vercel`)** — подтверждённая доступность, единый origin `/api/v1` |
| **Хеширование паролей (`NFR-01`)** | **`PBKDF2-HMAC-SHA256` (stdlib, 260 000 итераций + 16-байтная соль)** — нулевой риск сборки C-расширений на Windows и Vercel Linux, криптостойкий стандарт NIST | **`bcrypt` / `argon2-cffi`** — требует платформенных wheel-пакетов, периодически ломает сборку serverless bundle | **Вариант А (`PBKDF2-HMAC-SHA256`)** — надёжно работает на любой ОС и соответствует `NFR-01` |
| **Изображения товаров** | **Локальные статические ассеты в `frontend/public/images/` + ввод URL** — не стираются на эфемерном диске PaaS, мгновенно грузятся с CDN | **Загрузка файлов на диск бэкенда** — файлы теряются при каждом перезапуске serverless/контейнера | **Вариант А** — совместимо со stateless PaaS (`NFR-05`) |
| **Локальная БД для разработки и CI-тестов** | **SQLite (in-memory / файл) в `pytest` + PostgreSQL драйвер `psycopg[binary]` в prod** — мгновенный запуск `pytest` без локального Docker | **Обязательный локальный PostgreSQL** — Docker и локальный Postgres отсутствуют на машине разработчика | **Вариант А** — SQLAlchemy 2.0 + Alembic с кросс-совместимыми типами (`Numeric`, `DateTime(timezone=True)`, `CheckConstraint`) |

---

## 3. Обратная совместимость, раскатка и откат (Rollout & Rollback)

- **Порядок раскатки (первичный деплой):**
  1. Создать БД PostgreSQL в Supabase (или Neon) и получить `DATABASE_URL` (transaction pooler / direct SSL connection string).
  2. Накатить миграцию: `alembic upgrade head` и запустить идемпотентный `seed.py` (с приватными паролями `FLORIST_PASSWORD` / `MANAGER_PASSWORD` из env).
  3. Задать переменные окружения в Vercel (`DATABASE_URL`, `JWT_SECRET`, `FLORIST_EMAIL`, `FLORIST_PASSWORD`, `MANAGER_EMAIL`, `MANAGER_PASSWORD`, `AUTO_INIT_DB=false`).
  4. Подключить GitHub-репозиторий к Vercel → автосборка `frontend/dist` и деплой `api/index.py` → smoke-check `GET /api/v1/health`, витрины и RBAC.
- **Обратная совместимость:** greenfield-проект; публичные контракты версионируются под префиксом `/api/v1`.
- **План отката:** откат деплоя в Vercel на предыдущий релиз за 1 клик; откат схемы БД через `alembic downgrade -1` (для начальной версии — `alembic downgrade base`).

---

## 4. Наблюдаемость и риски

- **Логи и диагностика:** `[Предложение]` структурированные логи FastAPI (request method, path, status, latency, error_code) без вывода паролей, JWT и ПДн; эндпоинт `GET /api/v1/health` проверяет `SELECT 1` к БД.
- **Технические риски:**
  - `[Риск]` **Connection pooling на Serverless + PostgreSQL:** при использовании Vercel Serverless необходимо использовать `NullPool` (или Supabase Transaction Pooler порт `6543`) во избежание исчерпания лимита подключений БД.
  - `[Риск]` **Бесплатный Supabase ставит проект на паузу через 7 дней без активности:** документировать в `README.md` (либо использовать Neon, если консоль доступна в браузере).
  - `[Риск]` **Хранение секретов:** приватные логины/пароли `florist` и `manager` на проде задаются исключительно через Environment Variables в Vercel и никогда не коммитятся в Git.
