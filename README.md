# User Service (Node.js / TypeScript)

Сервис работы с пользователями по ТЗ (`ТЗ_Node.js.docx`).

## Возможности

- Регистрация пользователя
- Авторизация (JWT Bearer) + refresh tokens (rotation)
- Получение пользователя по ID (admin или пользователь сам себя)
- Получение списка пользователей (только admin)
- Блокировка пользователя (admin или пользователь сам себя)
- Разблокировка/изменение статуса
- Смена пароля (self с currentPassword или admin reset)
- Метрики Prometheus (`/metrics`) и requestId (`x-request-id`)

## Модель пользователя

- `fullName` — ФИО
- `birthDate` — дата рождения
- `email` — уникальный
- `passwordHash` — хеш пароля (bcrypt)
- `role` — `admin | user`
- `isActive` — активен/заблокирован

## Быстрый старт (локально)

1) Поднять Postgres:

```bash
docker compose up -d db
```

2) Создать `.env` по примеру:

```bash
cp .env.example .env
```

3) Установить зависимости и применить миграции:

```bash
npm install
npm run prisma:migrate
```

4) (Опционально) создать первого admin (если заполнены `ADMIN_*` в `.env`):

```bash
npm run db:seed
```

5) Запуск в dev-режиме:

```bash
npm run dev
```

Проверка здоровья: `GET /health`.

Документация Swagger UI: `GET /docs` (спека: `GET /openapi.json`).

Метрики Prometheus: `GET /metrics`.

## Запуск целиком в Docker

```bash
docker compose up --build
```

## OpenAPI/Swagger

Спецификация **генерируется автоматически из Zod-схем** (см. `src/openapi/document.ts`).

## API

### Регистрация

`POST /api/v1/auth/register` (есть alias `POST /api/auth/register`)

Body:

```json
{
  "fullName": "Иванов Иван Иванович",
  "birthDate": "2000-01-02",
  "email": "user@example.com",
  "password": "password1234"
}
```

### Логин

`POST /api/v1/auth/login` (есть alias `POST /api/auth/login`)

Body:

```json
{
  "email": "user@example.com",
  "password": "password1234"
}
```

Response:

```json
{
  "accessToken": "...",
  "refreshToken": "...",
  "refreshTokenExpiresAt": "2026-04-01T00:00:00.000Z"
}
```

### Refresh

`POST /api/v1/auth/refresh`

```json
{ "refreshToken": "..." }
```

### Logout

`POST /api/v1/auth/logout`

```json
{ "refreshToken": "..." }
```

### Получить пользователя по ID

`GET /api/v1/users/:id`

Требуется `Authorization: Bearer <token>`. Доступ: `admin` или `self`.

### Получить список пользователей

`GET /api/v1/users?take=50&skip=0`

Требуется `Authorization: Bearer <token>`. Доступ: только `admin`.

### Заблокировать пользователя

`POST /api/v1/users/:id/block`

Требуется `Authorization: Bearer <token>`. Доступ: `admin` или `self`.

### Разблокировать пользователя

`POST /api/v1/users/:id/unblock`

### Изменить статус пользователя

`PATCH /api/v1/users/:id`

Body:

```json
{ "isActive": true }
```

### Сменить пароль

`POST /api/v1/users/:id/change-password`

Body (self):

```json
{ "currentPassword": "old...", "newPassword": "newpass1234" }
```

## Тесты

Интеграционные тесты используют **testcontainers** и сами поднимают Postgres в Docker.

```bash
npm install
npm test
```

