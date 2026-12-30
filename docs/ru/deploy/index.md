# Деплой

## Назначение

Раздел описывает стратегию деплоя проекта: окружения, сборку, публикацию изменений и откат.

## Область применения

Раздел применяется при выборе инфраструктуры и настроек публикации приложения.

## Содержание

### Локальная разработка

Docker Compose запускает четыре сервиса: `frontend`, `backend`, `postgres` и `minio`. Сервис `minio` использует MinIO-совместимый образ Silo (`pgsty/silo`); имя сервиса и переменные окружения остаются MinIO-совместимыми.

1. Скопируйте `.env.example` в `.env` и при необходимости заполните локальные значения, например `PROXYAPI_API_KEY` и `AI_MODEL`. Замените `JWT_SECRET` и пароли seeder-а вне локальной разработки.
2. Запустите `docker compose up --build`.
3. Откройте frontend по адресу `http://localhost:3000`, liveness backend — `http://localhost:3001/api/health`, readiness — `http://localhost:3001/api/health/ready`.
4. API хранилища доступно по адресу `http://localhost:9000`, консоль — `http://localhost:9001`.
5. Войдите на `http://localhost:3000/app/login` с учётной записью seeder-а: `admin@nornis.local` или `user@nornis.local` и паролями из `SEED_ADMIN_PASSWORD` и `SEED_USER_PASSWORD` в `.env` (dev-значения по умолчанию есть в `.env.example`).

При старте backend Compose применяет контракт Prisma к базе командой `npm run db:update` и запускает идемпотентный seeder командой `npm run db:seed`, затем запускает NestJS в watch-режиме. Seeder создаёт отсутствующие учётные записи и пропускает существующие, включая мягко удалённые. Оба приложения имеют Docker health-проверки; статус показывает `docker compose ps`.

Локальные проверки вне Docker:

```bash
# Frontend
cd project/frontend
npm test && npm run typecheck && npm run lint && npm run format:check && npm run steiger && npm run build

# Backend
cd project/backend
npm run build && npm run lint && npm test && npm run test:e2e
```

### Публикация документации

GitHub Pages публикует документацию через `.github/workflows/deploy.yml`. Workflow запускается при пуше в `main` и вручную. Источник Pages MUST быть настроен как GitHub Actions (`build_type: workflow`).

- Опубликованная документация: `https://paveltokarevofficial.github.io/nornis/`.
- Workflow задаёт `BASE_PATH` под путь репозитория и собирает VitePress в `docs/.vitepress/dist`.

### Окружения

Для приложения определено только локальное окружение разработки. Продакшен-окружение, CI/CD приложения и стратегия отката ещё не выбраны. Для документации используется публикация через GitHub Pages.

### Конфигурация

Переменные окружения задаются в `.env`, который MUST NOT коммититься. Шаблон хранится в `.env.example`. Переменные backend дополнительно валидируются при старте по схеме в `project/backend/src/config/env.ts`; некорректные значения останавливают контейнер при запуске. `JWT_SECRET` MUST иметь длину не менее 32 байт. `SEED_ADMIN_PASSWORD` и `SEED_USER_PASSWORD` MUST иметь длину не менее 8 символов и влияют только на учётные записи, создаваемые seeder-ом. Docker Compose передаёт локальные учётные данные Postgres и хранилища в `DATABASE_URL` и переменные `S3_*` для контейнера backend.
