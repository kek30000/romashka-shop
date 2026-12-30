# Спецификация MVP — Цветочный магазин «Ромашка» (`INDEX.md`)

<details>
<summary>История изменений</summary>

| Дата | Версия | Описание изменений |
| :--- | :--- | :--- |
| 2026-12-29 | 1.0 | Первичная спецификация MVP на основе учебных БТ (Confluence `pageId=58524581`) и решений discovery-интервью |
| 2026-12-30 | 2.0 | Переход на обновлённый стандарт харнесса SDD: обязательное разбиение на отдельные документы — `05-frontend/` (14 экранов/блоков), `06-api/` (56 методов API с разделом `3. Логика работы метода`), `07-db/` (общая страница БД + 15 таблиц) |

</details>

## Общие разделы спецификации и SDD-артефакты

| Раздел | Файл | Содержание |
| :--- | :--- | :--- |
| Состояние SDD | [STATE.md](./STATE.md) | Фаза, границы IN/OUT, подтверждённые решения |
| 01. Бизнес-требования | [01-business.md](./01-business.md) | Цели, AS IS / TO BE, User Stories, Use Cases, `BR-01`..`BR-09`, разрешение расхождений исходных БТ |
| 02. Функциональные требования | [02-functional.md](./02-functional.md) | `FR-01`..`FR-14` с трассировкой на `BR-xx` |
| 03. Нефункциональные требования | [03-non-functional.md](./03-non-functional.md) | `NFR-01`..`NFR-06` (безопасность, локализация, адаптивность, конкурентность, PaaS) |
| 04. Критерии приёмки | [04-acceptance-criteria.md](./04-acceptance-criteria.md) | `AC-01`..`AC-18` с трассировкой на `FR-xx` / `NFR-xx` |
| Review Gate | [review.md](./review.md) | Аудит спецификации по 17 проверкам СА и структурным правилам харнесса (`PASS`) |
| План реализации | [plan.md](./plan.md) | Архитектурные решения, стек, раскатка и откат |
| Задачи | [tasks.md](./tasks.md) | Атомарные задачи `T-01`..`T-10` со статусами |
| Тест-кейсы | [test-cases.md](./test-cases.md) | Матрица покрытия `AC-01`..`AC-18` → `TC-01`..`TC-20` и план `pytest` |

---

## 05. Описание фронтенда (`05-frontend/`)

> **1 документ = 1 экран / шаг сценария / переиспользуемый блок UI** (14 документов).

| № | Экран / Блок | Маршрут / Область | Доступ | Документ |
| :--- | :--- | :--- | :--- | :--- |
| 1 | Общая оболочка, навигация и `RoleRoute` | Все маршруты | `guest+` | [01-layout-navigation.md](./05-frontend/01-layout-navigation.md) |
| 2 | Переиспользуемый блок «Карточка товара» | `/`, `/catalog`, `/account` | `guest+` | [02-product-card.md](./05-frontend/02-product-card.md) |
| 3 | Главная страница | `/` | `guest+` | [03-home.md](./05-frontend/03-home.md) |
| 4 | Каталог букетов и цветов | `/catalog` | `guest+` | [04-catalog.md](./05-frontend/04-catalog.md) |
| 5 | Детальная карточка товара | `/catalog/:id` | `guest+` | [05-product-detail.md](./05-frontend/05-product-detail.md) |
| 6 | Конструктор авторского букета | `/builder` | `guest+` | [06-bouquet-builder.md](./05-frontend/06-bouquet-builder.md) |
| 7 | Корзина, оформление и подтверждение заказа | `/cart` (`cart`, `confirm`) | `guest+` | [07-cart-checkout.md](./05-frontend/07-cart-checkout.md) |
| 8 | Платёжный симулятор и электронный чек | `/cart` (`pay`, `done`) | Владелец / `guest_token` | [08-payment-simulator.md](./05-frontend/08-payment-simulator.md) |
| 9 | Акции и новости | `/promos` | `guest+` | [09-promos.md](./05-frontend/09-promos.md) |
| 10 | О магазине, реквизиты и отзывы | `/about` | `guest+` | [10-about-store.md](./05-frontend/10-about-store.md) |
| 11 | Вход, регистрация и сброс пароля | `/auth` | `guest` | [11-auth.md](./05-frontend/11-auth.md) |
| 12 | Личный кабинет покупателя | `/account` | `customer+` | [12-customer-account.md](./05-frontend/12-customer-account.md) |
| 13 | Рабочее место флориста | `/florist` | `florist`, `manager` | [13-florist-workspace.md](./05-frontend/13-florist-workspace.md) |
| 14 | Панель управления магазином (Управляющий) | `/manager` | `manager` | [14-manager-workspace.md](./05-frontend/14-manager-workspace.md) |

---

## 06. Описание методов API (`06-api/`)

> **1 документ = 1 метод REST API** с обязательным разделом `3. Логика работы метода` (56 документов).

### Публичная витрина, конструктор и заказы (13 методов)

| № | Метод | Доступ | Требования | Документ |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `GET /api/v1/health` | `guest+` | `NFR-05`, `NFR-06` | [get-health.md](./06-api/get-health.md) |
| 2 | `GET /api/v1/home` | `guest+` (опц. JWT) | `FR-01`, `FR-12` | [get-home.md](./06-api/get-home.md) |
| 3 | `GET /api/v1/store` | `guest+` | `FR-09`, `FR-12` | [get-store.md](./06-api/get-store.md) |
| 4 | `GET /api/v1/promos` | `guest+` | `FR-12` | [get-promos.md](./06-api/get-promos.md) |
| 5 | `GET /api/v1/products` | `guest+` (опц. JWT) | `FR-01` | [get-products.md](./06-api/get-products.md) |
| 6 | `GET /api/v1/products/{product_id}` | `guest+` (опц. JWT) | `FR-01`, `FR-08` | [get-products-by-id.md](./06-api/get-products-by-id.md) |
| 7 | `GET /api/v1/builder/components` | `guest+` | `FR-02` | [get-builder-components.md](./06-api/get-builder-components.md) |
| 8 | `POST /api/v1/builder/price` | `guest+` | `FR-02` | [post-builder-price.md](./06-api/post-builder-price.md) |
| 9 | `POST /api/v1/orders` | `guest+` (опц. JWT) | `FR-05`, `NFR-04` | [post-orders.md](./06-api/post-orders.md) |
| 10 | `GET /api/v1/orders/{order_id}` | Владелец / `guest_token` / staff | `FR-05`, `FR-08` | [get-orders-by-id.md](./06-api/get-orders-by-id.md) |
| 11 | `POST /api/v1/orders/{order_id}/pay` | Владелец / `guest_token` / staff | `FR-06`, `NFR-01` | [post-orders-pay.md](./06-api/post-orders-pay.md) |
| 12 | `POST /api/v1/orders/{order_id}/cancel` | Владелец / `guest_token` / staff | `FR-07` | [post-orders-cancel.md](./06-api/post-orders-cancel.md) |
| 13 | `GET /api/v1/account/orders` | `customer+` | `FR-08` | [get-account-orders.md](./06-api/get-account-orders.md) |

### Авторизация, профиль, избранное, отзывы, жалобы и уведомления (22 метода)

| № | Метод | Доступ | Требования | Документ |
| :--- | :--- | :--- | :--- | :--- |
| 14 | `POST /api/v1/auth/register` | `guest` | `FR-03`, `FR-04`, `NFR-01` | [post-auth-register.md](./06-api/post-auth-register.md) |
| 15 | `POST /api/v1/auth/login` | `guest+` | `FR-03`, `NFR-01` | [post-auth-login.md](./06-api/post-auth-login.md) |
| 16 | `GET /api/v1/auth/me` | `customer+` | `FR-03`, `FR-04` | [get-auth-me.md](./06-api/get-auth-me.md) |
| 17 | `POST /api/v1/auth/password-reset/request` | `guest+` | `FR-03` | [post-auth-password-reset-request.md](./06-api/post-auth-password-reset-request.md) |
| 18 | `POST /api/v1/auth/password-reset/confirm` | `guest+` | `FR-03`, `NFR-01` | [post-auth-password-reset-confirm.md](./06-api/post-auth-password-reset-confirm.md) |
| 19 | `GET /api/v1/account/profile` | `customer+` | `FR-08` | [get-account-profile.md](./06-api/get-account-profile.md) |
| 20 | `PATCH /api/v1/account/profile` | `customer+` | `FR-08` | [patch-account-profile.md](./06-api/patch-account-profile.md) |
| 21 | `POST /api/v1/account/change-password` | `customer+` | `FR-08`, `NFR-01` | [post-account-change-password.md](./06-api/post-account-change-password.md) |
| 22 | `DELETE /api/v1/account/profile` | `customer` | `FR-08` | [delete-account-profile.md](./06-api/delete-account-profile.md) |
| 23 | `GET /api/v1/account/favorites` | `customer+` | `FR-08` | [get-account-favorites.md](./06-api/get-account-favorites.md) |
| 24 | `POST /api/v1/account/favorites/{product_id}` | `customer+` | `FR-08` | [post-account-favorites-by-id.md](./06-api/post-account-favorites-by-id.md) |
| 25 | `DELETE /api/v1/account/favorites/{product_id}` | `customer+` | `FR-08` | [delete-account-favorites-by-id.md](./06-api/delete-account-favorites-by-id.md) |
| 26 | `GET /api/v1/reviews` | `guest+` (опц. JWT) | `FR-09` | [get-reviews.md](./06-api/get-reviews.md) |
| 27 | `POST /api/v1/reviews` | `customer+` | `FR-09` | [post-reviews.md](./06-api/post-reviews.md) |
| 28 | `DELETE /api/v1/reviews/{review_id}` | `customer+` (автор, ≤ 12 ч) | `FR-09` | [delete-reviews-by-id.md](./06-api/delete-reviews-by-id.md) |
| 29 | `GET /api/v1/account/complaints` | `customer+` | `FR-09` | [get-account-complaints.md](./06-api/get-account-complaints.md) |
| 30 | `POST /api/v1/account/complaints` | `customer+` | `FR-09` | [post-account-complaints.md](./06-api/post-account-complaints.md) |
| 31 | `GET /api/v1/notifications` | `customer+` | `FR-14` | [get-notifications.md](./06-api/get-notifications.md) |
| 32 | `POST /api/v1/notifications/{notification_id}/read` | `customer+` | `FR-14` | [post-notifications-read.md](./06-api/post-notifications-read.md) |
| 33 | `POST /api/v1/notifications/read-all` | `customer+` | `FR-14` | [post-notifications-read-all.md](./06-api/post-notifications-read-all.md) |
| 34 | `GET /api/v1/notifications/preferences` | `customer+` | `FR-14` | [get-notifications-preferences.md](./06-api/get-notifications-preferences.md) |
| 35 | `PATCH /api/v1/notifications/preferences` | `customer+` | `FR-14` | [patch-notifications-preferences.md](./06-api/patch-notifications-preferences.md) |

### Приватные кабинеты Флориста и Управляющего (21 метод)

| № | Метод | Доступ | Требования | Документ |
| :--- | :--- | :--- | :--- | :--- |
| 36 | `GET /api/v1/florist/orders` | `florist`, `manager` | `FR-04`, `FR-07` | [get-florist-orders.md](./06-api/get-florist-orders.md) |
| 37 | `POST /api/v1/florist/orders/{order_id}/status` | `florist`, `manager` | `FR-04`, `FR-07` | [post-florist-orders-status.md](./06-api/post-florist-orders-status.md) |
| 38 | `GET /api/v1/florist/products` | `florist`, `manager` | `FR-04`, `FR-10` | [get-florist-products.md](./06-api/get-florist-products.md) |
| 39 | `POST /api/v1/florist/products` | `florist`, `manager` | `FR-04`, `FR-10` | [post-florist-products.md](./06-api/post-florist-products.md) |
| 40 | `PATCH /api/v1/florist/products/{product_id}` | `florist`, `manager` | `FR-04`, `FR-10` | [patch-florist-products-by-id.md](./06-api/patch-florist-products-by-id.md) |
| 41 | `DELETE /api/v1/florist/products/{product_id}` | `florist`, `manager` | `FR-04`, `FR-10` | [delete-florist-products-by-id.md](./06-api/delete-florist-products-by-id.md) |
| 42 | `POST /api/v1/florist/products/{product_id}/restore` | `florist`, `manager` | `FR-04`, `FR-10` | [post-florist-products-restore.md](./06-api/post-florist-products-restore.md) |
| 43 | `GET /api/v1/florist/stock` | `florist`, `manager` | `FR-04`, `FR-11` | [get-florist-stock.md](./06-api/get-florist-stock.md) |
| 44 | `GET /api/v1/florist/restock-requests` | `florist`, `manager` | `FR-04`, `FR-11` | [get-florist-restock-requests.md](./06-api/get-florist-restock-requests.md) |
| 45 | `POST /api/v1/florist/restock-requests` | `florist`, `manager` | `FR-04`, `FR-11` | [post-florist-restock-requests.md](./06-api/post-florist-restock-requests.md) |
| 46 | `POST /api/v1/manager/restock-requests/{request_id}/decision` | `manager` | `FR-04`, `FR-11` | [post-manager-restock-decision.md](./06-api/post-manager-restock-decision.md) |
| 47 | `GET /api/v1/manager/promos` | `manager` | `FR-04`, `FR-12` | [get-manager-promos.md](./06-api/get-manager-promos.md) |
| 48 | `POST /api/v1/manager/promos` | `manager` | `FR-04`, `FR-12` | [post-manager-promos.md](./06-api/post-manager-promos.md) |
| 49 | `PATCH /api/v1/manager/promos/{promo_id}` | `manager` | `FR-04`, `FR-12` | [patch-manager-promos-by-id.md](./06-api/patch-manager-promos-by-id.md) |
| 50 | `DELETE /api/v1/manager/promos/{promo_id}` | `manager` | `FR-04`, `FR-12` | [delete-manager-promos-by-id.md](./06-api/delete-manager-promos-by-id.md) |
| 51 | `POST /api/v1/manager/promos/{promo_id}/restore` | `manager` | `FR-04`, `FR-12` | [post-manager-promos-restore.md](./06-api/post-manager-promos-restore.md) |
| 52 | `PUT /api/v1/manager/store` | `manager` | `FR-04`, `FR-12` | [put-manager-store.md](./06-api/put-manager-store.md) |
| 53 | `GET /api/v1/manager/complaints` | `manager` | `FR-04`, `FR-12` | [get-manager-complaints.md](./06-api/get-manager-complaints.md) |
| 54 | `PATCH /api/v1/manager/complaints/{complaint_id}` | `manager` | `FR-04`, `FR-12` | [patch-manager-complaints-by-id.md](./06-api/patch-manager-complaints-by-id.md) |
| 55 | `GET /api/v1/manager/reports/stock` | `manager` | `FR-04`, `FR-13` | [get-manager-reports-stock.md](./06-api/get-manager-reports-stock.md) |
| 56 | `GET /api/v1/manager/reports/finance` | `manager` | `FR-04`, `FR-13` | [get-manager-reports-finance.md](./06-api/get-manager-reports-finance.md) |

---

## 07. Описание базы данных (`07-db/`)

> **1 общая страница БД + 1 документ на каждую таблицу** (16 документов).

- **Общая страница БД:** [romashka.md](./07-db/romashka.md) *(ER-диаграмма Mermaid, DBML, общий реестр таблиц)*

| № | Таблица | Назначение | Документ |
| :--- | :--- | :--- | :--- |
| 1.1 | `romashka.users` | Учётные записи покупателей и сотрудников | [1.1-romashka.users.md](./07-db/1.1-romashka.users.md) |
| 1.2 | `romashka.password_reset_codes` | Коды симулятора сброса пароля и лимиты попыток | [1.2-romashka.password_reset_codes.md](./07-db/1.2-romashka.password_reset_codes.md) |
| 1.3 | `romashka.store_settings` | Реквизиты, контакты и график магазина | [1.3-romashka.store_settings.md](./07-db/1.3-romashka.store_settings.md) |
| 1.4 | `romashka.products` | Объявления каталога и компоненты конструктора | [1.4-romashka.products.md](./07-db/1.4-romashka.products.md) |
| 1.5 | `romashka.favorites` | Избранные товары покупателей | [1.5-romashka.favorites.md](./07-db/1.5-romashka.favorites.md) |
| 1.6 | `romashka.orders` | Заказы (гостевые и авторизованные) | [1.6-romashka.orders.md](./07-db/1.6-romashka.orders.md) |
| 1.7 | `romashka.order_items` | Позиции заказа со снимком цен и состава | [1.7-romashka.order_items.md](./07-db/1.7-romashka.order_items.md) |
| 1.8 | `romashka.order_events` | Аудит-журнал переходов статусов и событий | [1.8-romashka.order_events.md](./07-db/1.8-romashka.order_events.md) |
| 1.9 | `romashka.payments` | Платежи, электронные чеки и возвраты | [1.9-romashka.payments.md](./07-db/1.9-romashka.payments.md) |
| 1.10 | `romashka.reviews` | Отзывы и оценки покупателей | [1.10-romashka.reviews.md](./07-db/1.10-romashka.reviews.md) |
| 1.11 | `romashka.complaints` | Жалобы и обращения покупателей | [1.11-romashka.complaints.md](./07-db/1.11-romashka.complaints.md) |
| 1.12 | `romashka.restock_requests` | Заявки на пополнение остатков и накладные | [1.12-romashka.restock_requests.md](./07-db/1.12-romashka.restock_requests.md) |
| 1.13 | `romashka.promos` | Акции и новости магазина | [1.13-romashka.promos.md](./07-db/1.13-romashka.promos.md) |
| 1.14 | `romashka.notifications` | Внутренние уведомления | [1.14-romashka.notifications.md](./07-db/1.14-romashka.notifications.md) |
| 1.15 | `romashka.notification_preferences` | Персональные настройки типов уведомлений | [1.15-romashka.notification_preferences.md](./07-db/1.15-romashka.notification_preferences.md) |

---

## Сквозная трассируемость

- **Бизнес-требования:** `BR-01`..`BR-09`
- **Функциональные требования:** `FR-01`..`FR-14`
- **Нефункциональные требования:** `NFR-01`..`NFR-06`
- **Критерии приёмки:** `AC-01`..`AC-18`
- **Раздел 08 (Брокеры):** не применим в MVP (синхронный REST API + PostgreSQL).
