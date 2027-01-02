# Деплой

## Назначение

Раздел описывает стратегию деплоя проекта: окружения, сборку, публикацию изменений и откат.

## Область применения

Раздел применяется при выборе инфраструктуры и настроек публикации приложения.

## Содержание

### Локальная разработка

Docker Compose запускает четыре сервиса: `frontend`, `backend`, `postgres` и `minio`. Сервис `minio` использует MinIO-совместимый образ Silo (`pgsty/silo`); имя сервиса и переменные окружения остаются MinIO-совместимыми.

Схема локальной инфраструктуры:

```mermaid
flowchart TB
    Browser["Браузер разработчика"]

    subgraph Compose["Локальный Docker Compose"]
        Frontend["frontend :3000"]
        Backend["backend :3001<br/>db:update → db:seed (пользователи, модели) → start:dev"]
        Postgres[("postgres :5432")]
        Minio[("minio :9000 / :9001<br/>pgsty/silo")]

        Frontend -->|"API-вызовы, запуск после готовности backend"| Backend
        Backend -->|"Prisma, запуск после готовности postgres"| Postgres
        Backend -->|"S3, запуск после готовности minio"| Minio
    end

    ProxyAPI["ProxyAPI"]

    Browser --> Frontend
    Backend -->|"потоковый ИИ /chat/completions и подтверждённый /images/generations"| ProxyAPI
```

1. Скопируйте `.env.example` в `.env` и заполните локальные значения. `PROXYAPI_API_KEY` может оставаться пустым во время разработки: приложение запускается и CRUD чатов работает, а отправка ИИ-сообщений возвращает `503 ai_not_configured` до установки ключа. Замените `JWT_SECRET` вне локальной разработки.
2. Запустите `docker compose up --build`.
3. Откройте frontend по адресу `http://localhost:3000`, liveness backend — `http://localhost:3001/api/health`, readiness — `http://localhost:3001/api/health/ready`.
4. API хранилища доступно по адресу `http://localhost:9000`, консоль — `http://localhost:9001`.
5. Войдите на `http://localhost:3000/app/login` с учётной записью seeder-а: `admin@gmail.com` / `admin` или `user@gmail.com` / `user`.

При старте backend Compose применяет контракт Prisma к базе командой `npm run db:update` и запускает идемпотентный seeder командой `npm run db:seed`, затем запускает NestJS в watch-режиме. Seeder создаёт отсутствующие учётные записи и модели ИИ (две текстовые модели DeepSeek V4.1 Flash 1214 и более дешёвую DeepSeek V4 Flash и четыре графические модели Qwen с описаниями назначения, качества и стоимости), пропускает существующие учётные записи, включая мягко удалённые, и существующие ключи моделей без их изменения. Оба приложения имеют Docker health-проверки; статус показывает `docker compose ps`.

Docker Compose хранит `node_modules` каждого сервиса в именованном volume (`frontend-node-modules` или `backend-node-modules`), поэтому установка зависимостей только на хосте не обновляет запущенное приложение. После изменения зависимостей выполните `docker compose exec -T frontend npm install && docker compose restart frontend` для frontend или `docker compose exec -T backend npm install && docker compose restart backend` для backend и убедитесь, что сервис запускается без ошибок отсутствующих модулей и отвечает по локальному адресу. Если контейнер сервиса не запущен, сначала установите зависимости в одноразовом контейнере, например `docker compose run --rm --no-deps frontend npm install`, затем запустите сервис командой `docker compose up -d --build`.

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

```mermaid
flowchart LR
    subgraph Repo["Репозиторий"]
        Trigger["Пуш в main или ручной запуск"]
        Sources["Исходники docs/"]
    end

    subgraph CI["GitHub Actions"]
        Build["npm ci<br/>npm run docs:build<br/>Задание BASE_PATH"]
        Artifact["Артефакт Pages"]
        Deploy["deploy-pages"]
        Build --> Artifact --> Deploy
    end

    subgraph Hosting["GitHub Pages"]
        Pages["Опубликованная документация"]
    end

    Trigger --> Build
    Sources --> Build
    Deploy --> Pages
```

- Опубликованная документация: `https://paveltokarevofficial.github.io/nornis/`.
- Workflow задаёт `BASE_PATH` под путь репозитория и собирает VitePress в `docs/.vitepress/dist`.

### Окружения

Для приложения определено только локальное окружение разработки. Продакшен-окружение, CI/CD приложения и стратегия отката ещё не выбраны. Для документации используется публикация через GitHub Pages.

### Конфигурация

Переменные окружения задаются в `.env`, который MUST NOT коммититься. Шаблон хранится в `.env.example`. Переменные backend дополнительно валидируются при старте по схеме в `project/backend/src/config/env.ts`; некорректные значения останавливают контейнер при запуске. `JWT_SECRET` MUST иметь длину не менее 32 байт. Учётные данные seeder-а фиксированы в коде и не настраиваются переменными окружения. Docker Compose передаёт локальные учётные данные Postgres и хранилища в `DATABASE_URL` и переменные `S3_*` для контейнера backend. ИИ использует `PROXYAPI_BASE_URL` (по умолчанию `https://api.proxyapi.ru/v1`), необязательный `PROXYAPI_API_KEY`, необязательный `AI_MODEL` (ключ текстовой модели по умолчанию `deepseek/deepseek-v4.1-flash-1214`, сопоставляемый со строками `TEXT` заполненного каталога `AiModel`) и необязательный `AI_IMAGE_MODEL` (ключ графической модели по умолчанию `qwen/qwen-image-2.1-turbo`, сопоставляемый со строками `IMAGE`); пользователи могут выбирать заполненные текстовые и графические модели раздельно в настройках заголовка чата, а пустой ключ отключает отправку сообщений и подтверждение изображений с `503 ai_not_configured`, не блокируя запуск.
