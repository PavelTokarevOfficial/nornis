# Nornis

Сервис для создания вымышленных вселенных: автор описывает мир, правила, лор и персонажей, а затем развивает целостные сюжеты с помощью ИИ-сценариста.

## Стек

- **Frontend:** Nuxt 4, Vue 3, TypeScript, Feature-Sliced Design, Tailwind CSS, shadcn-vue, Pinia, VueUse, `@nuxtjs/i18n` (ru/en).
- **Backend:** NestJS 12 (модульный монолит), Prisma 8, PostgreSQL.
- **Инфраструктура:** Docker Compose, S3-совместимое хранилище (сервис `minio`), ProxyAPI (OpenAI-совместимый API с настраиваемой моделью).

## Структура

```text
/
├── docs/               # документация VitePress (ru / en)
├── .agents/            # правила, чек-листы и Skills для AI-агентов
├── project/
│   ├── frontend/       # приложение Nuxt 4
│   └── backend/        # приложение NestJS 12
├── docker-compose.yml  # локальные сервисы
├── .env.example        # шаблон переменных окружения
└── AGENTS.md           # точка входа для AI-агентов
```

## Быстрый старт

1. Скопируйте `.env.example` в `.env` и при необходимости заполните значения. Вне локальной разработки замените `JWT_SECRET` и пароли seeder-а.
2. Запустите `docker compose up --build`.
3. Откройте frontend: `http://localhost:3000`, API: `http://localhost:3001/api/health`.
4. Войдите на `http://localhost:3000/app/login` с учётной записью `admin@nornis.local` или `user@nornis.local` и паролем из `SEED_ADMIN_PASSWORD` или `SEED_USER_PASSWORD` в `.env` (dev-значения по умолчанию есть в `.env.example`).

Backend при старте применяет контракт Prisma и запускает идемпотентный seeder; повторный запуск не изменяет существующие и мягко удалённые учётные записи. Проверка готовности базы данных: `GET http://localhost:3001/api/health/ready`.

Сервисы локального окружения:

- `postgres` — PostgreSQL на `localhost:5432`.
- `minio` — S3-совместимое хранилище на `localhost:9000`, консоль на `localhost:9001`.
- `backend` — NestJS API на `localhost:3001`.
- `frontend` — Nuxt на `localhost:3000`.

## Документация

Опубликованная документация: `https://paveltokarevofficial.github.io/nornis/`.

```bash
cd docs
npm install
npm run docs:dev
```

Сборка документации: `npm run docs:build`.

Начинать работу с проектом удобнее с [`docs/ru/about.md`](docs/ru/about.md), [`docs/ru/architecture/index.md`](docs/ru/architecture/index.md) и [`AGENTS.md`](AGENTS.md).
