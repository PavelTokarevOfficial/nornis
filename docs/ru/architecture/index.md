# Архитектура

## Назначение

Документ описывает структуру репозитория, технологический стек, архитектуру приложения, интеграции и инфраструктуру. Поведение функций описано в [Спецификациях](../specifications/).

## Область применения

Документ относится к коду в `project/frontend/` и `project/backend/`, `docker-compose.yml` и внешним интеграциям.

## Текущая структура репозитория

```text
/
├── docs/               # документация (VitePress + Mermaid, ru/en)
├── .agents/            # инструкции, правила, чек-листы и Skills для AI-агентов
├── project/
│   ├── frontend/       # приложение Nuxt 4
│   └── backend/        # приложение NestJS 12
├── docker-compose.yml  # локальная инфраструктура и сервисы
├── .env.example        # шаблон переменных окружения
├── AGENTS.md
├── README.md
└── .gitignore
```

- `docs/` — внутренняя документация проекта.
- `.agents/` — правила агента, чек-листы и Skills в `.agents/skills/`.
- `project/frontend/` — клиентское приложение.
- `project/backend/` — серверное приложение.
- `docker-compose.yml` — локальные Docker-сервисы.

## Стек

| Область | Технология |
| --- | --- |
| Frontend | Nuxt 4, Vue 3, TypeScript, Tailwind CSS, shadcn-vue, Pinia, VueUse, Lucide, `@nuxtjs/i18n`, `zod`, `vee-validate`, `@vee-validate/zod`, `vue-advanced-cropper`, Milkdown/Crepe (`@milkdown/crepe`, `@milkdown/kit`) |
| Качество frontend | ESLint, Prettier, Steiger с `@feature-sliced/steiger-plugin`, Nuxt DevTools |
| Тестирование | Frontend: Vitest, `@nuxt/test-utils`, `@vue/test-utils`, `happy-dom`; backend: Vitest, `@nestjs/testing`, Supertest |
| Backend | NestJS 12, TypeScript, npm |
| Данные | Prisma 8, PostgreSQL 18 |
| Хранилище | S3-совместимое хранилище (локально MinIO-совместимый сервер Silo) |
| ИИ | OpenAI-совместимый API ProxyAPI, настраиваемая модель |
| Инфраструктура | Docker, Docker Compose |

## Архитектура системы

```mermaid
flowchart LR
    subgraph Client["Клиент (Nuxt 4)"]
        UI["Страницы, виджеты, функции"]
        APIClient["shared/api<br/>bearer-аутентификация и повтор"]
        Session["shared/session"]
        UI --> APIClient
        APIClient --> Session
    end

    subgraph Server["Backend (NestJS 12)"]
        Controllers["REST-контроллеры<br/>/api"]
        Domain["Доменные модули<br/>auth, users, projects, documents, storage"]
        Prisma["Prisma 8"]
        AIShell["модуль ai (будущее)"]
        Controllers --> Domain
        Domain --> Prisma
    end

    subgraph Infrastructure["Инфраструктура"]
        Postgres[("PostgreSQL 18")]
        Storage[("S3-совместимое хранилище")]
    end

    ProxyAPI["ProxyAPI<br/>OpenAI-совместимый API"]

    APIClient -->|"JSON / multipart"| Controllers
    Prisma --> Postgres
    Domain --> Storage
    AIShell -.->|"будущая интеграция"| ProxyAPI
```

## Архитектура frontend

- Каталог `app/` Nuxt 4 — каталог приложения Nuxt, настроенный как `srcDir`: маршруты остаются в `app/pages/`, макеты — в `app/layouts/`, плагины Nuxt — в `app/plugins/`, статические ресурсы — в `app/assets/`. В оболочке Nuxt нет FSD-слайсов.
- Слои Feature-Sliced Design (FSD) размещаются в корне frontend-проекта рядом с `app/`: `pages`, `widgets`, `features`, `entities`, `shared`. Они импортируются через корневой алиас `~~/`. В текущей реализации используются слайсы страниц (`landing`, `projects`, `login`, `project-detail`, `project-settings`, `project-members`, `document`, `profile`), виджеты `app-shell` и `project-shell`, функции (`auth`, `locale-switcher`, `theme-switcher`), сущности `project` и `document`, а также `shared` (`api`, `session`, `lib`, `ui`). Так как Nuxt 4 резервирует корневой `shared/` для общего кода приложения и сервера и выносит его из серверного бандла, `nuxt.config.ts` направляет `dir.shared` в неиспользуемый `app/shared`, оставляя корневой `shared/` за FSD-слоем. Tailwind CSS v4 автоматически сканирует только каталог CSS-файла, поэтому `app/assets/css/main.css` объявляет `@source` для `app` и каждого корневого FSD-слоя.
- Слайс страницы `document` отвечает за страницу документа и лениво загружаемый редактор Milkdown/Crepe; сущность `entities/document` содержит типы документов, пресеты, помощники дерева, схемы валидации, запросы API, Pinia-хранилище `document-tree` и аутентифицированный прокси изображений; `widgets/project-shell` содержит дерево документов проекта в сайдбаре.
- Файлы маршрутов Nuxt в `app/pages/**` — тонкие адаптеры, которые импортируют и рендерят соответствующий компонент страницы из `~~/pages/<slice>`. В них MUST NOT быть состояния, вызовов API, навигации, валидации, сопоставления ошибок или обработчиков.
- Слайсы страниц хранят компоновку маршрута в `ui`, состояние и действия страницы в `model` и предоставляют компоненты через `index.ts`. Одноразовые диалоги, формы, схемы и композаблы конкретной страницы живут в её слайсе; переиспользуемые на нескольких страницах действия находятся в `features`, общая верхняя строка `/app` и оболочка профиля — в `widgets/app-shell`, а общая оболочка проекта и загрузка/проверка доступа страниц проекта — в `widgets/project-shell`.
- UI-компоненты слайсов страниц, виджетов, функций и сущностей MUST только компоновать разметку и привязывать переиспользуемые композаблы из `model`. Они MUST NOT вызывать API-клиенты, запускать таймеры, сопоставлять ошибки API, управлять асинхронной бизнес-логикой или выполнять навигацию самостоятельно. Модели сущностей отвечают за поведение сущностей, например загрузку blob обложки и предпросмотр; модели страниц — за действия, помощники валидации и схемы форм; модели функций — за действия и схемы форм; модели виджетов — за поведение оболочки; `shared/ui/avatar` предоставляет `UserAvatar` и аутентифицированную загрузку аватара.
- Импорты MUST идти только сверху вниз по слоям: `pages` → `widgets` → `features` → `entities` → `shared`. Нижний слой MUST NOT импортировать из верхнего.
- Каждый слайс предоставляет публичный API через `index.ts`. Другие слайсы MUST импортировать только из него.
- Главная страница использует SSR или SSG. Маршруты приложения под `/app` (и `/en/app`), включая `/app/login`, `/app/project/:slug`, `/app/project/:slug/settings`, `/app/project/:slug/members`, `/app/project/:slug/docs/:documentId` и `/app/profile/info`, используют клиентский рендеринг (`ssr: false`). Ключ маршрута документа привязан к маршруту и slug проекта, поэтому переключение документов сохраняет смонтированными `ProjectShell` и страницу документа, а меняется только содержимое редактора.
- Языки интерфейса — русский (`ru`) и английский (`en`), управляются `@nuxtjs/i18n`, сообщения лежат в `i18n/locales/`. Язык по умолчанию — русский.
- Клиентским состоянием управляет Pinia, когда нужны хранилища. Сводки дерева документов кешируются для каждого slug проекта в Pinia-хранилище `document-tree`. Общий доступ к API находится в `shared/api`; сессия аутентификации находится в `shared/session` как реактивное состояние модуля, сохраняемое в `localStorage`, содержит `id`, `email`, `nickname`, `role` и `avatarUrl` пользователя, принимает старые сохранённые сессии без `avatarUrl`, предоставляет помощник обновления для немедленной синхронизации профиля и обновляет кешированного пользователя через `/auth/me` при запуске клиента.
- API-клиент добавляет bearer-аутентификацию, сериализует JSON и `FormData`, разбирает структурированные ошибки API, один раз ротирует refresh-токен при `401` и предоставляет методы `request` и `requestBlob`. Обложки проектов, аватары пользователей и изображения документов загружаются как аутентифицированные blob и отображаются через object URL; object URL аватаров освобождаются при изменении и размонтировании, а прокси изображений документов кеширует object URL для каждого URL и освобождает их при размонтировании страницы документа.
- Формы проектов валидируются схемами `zod` через `vee-validate` и `@vee-validate/zod` и отображают поля через компоненты `Form` из shadcn-vue. Модельные сегменты страниц и функций содержат схемы форм; `entities/project` содержит помощники проверки обложки и UI проектов, слайс страницы `profile` содержит проверку аватара и помощники загрузки, а `shared/ui/avatar` предоставляет `UserAvatar` и аутентифицированную загрузку аватара.
- Компоненты shadcn-vue хранятся как исходники в `shared/ui`; `components.json` направляет алиасы shadcn на `~~/shared/ui` и `~~/shared/lib`.
- Steiger проверяет стандартные правила FSD для корневых слоёв FSD; `steiger.config.ts` игнорирует каталог Nuxt `app/` и служебные файлы. `npm run steiger` не находит проблем. Проверки архитектуры MUST проходить до слияния изменений frontend.
- Тесты frontend используют Vitest с `@nuxt/test-utils`, `@vue/test-utils` и `happy-dom`. Тесты Nuxt лежат в `tests/nuxt/` и запускаются через `npm test`; `vitest.config.ts` настраивает окружение тестов Nuxt.
- Визуальные правила, порядок работы с компонентами shadcn-vue и соглашения светлой/тёмной темы описаны в [Стиле интерфейса](./ui-style).

Направление импортов слоёв FSD:

```mermaid
flowchart TD
    Routes["app/pages/**<br/>адаптеры маршрутов"] --> Pages["pages"]
    Pages --> Widgets["widgets"]
    Widgets --> Features["features"]
    Features --> Entities["entities"]
    Entities --> Shared["shared"]
```

## Архитектура backend

Backend — модульный монолит на NestJS 12. Модули разделены по доменам:

| Модуль | Ответственность |
| --- | --- |
| `auth`, `users` | Вход, JWT access и refresh токены, политика авторизации, аккаунты пользователей, уникальные ники и поиск по никам, обновление профиля текущего пользователя, смена пароля и аватары в S3 |
| `projects` | Рабочие пространства проектов, генерация slug, видимость, загрузка обложек в S3 и управление участниками владельцем |
| `documents` | Дерево документов проекта, типы документов и Markdown-содержимое, загрузка изображений документов в S3 и отдача изображений с проверкой доступа |
| `characters` | Персонажи проектов: характер, факты, особенности (будущая функция) |
| `stories` | Истории и сюжеты, связанные с проектами и персонажами (будущая функция) |
| `ai` | Абстракция провайдера ИИ, адаптер ProxyAPI, системные промпты, оркестрация генерации (будущая функция) |
| `storage` | S3-совместимый клиент хранилища, инициализация бакета и операции с объектами |
| `prisma` | Жизненный цикл Prisma-клиента и доступ к базе данных |
| `health` | Эндпоинты liveness и readiness |
| `config` | Валидируемая конфигурация окружения |

- Доменные модули лежат в `src/<module>/`. Модули `auth`, `users`, `projects`, `documents` и `storage` содержат реализованную логику; `characters`, `stories` и `ai` остаются каркасами. Функциональная разработка добавляет контроллеры, сервисы, DTO и тесты в соответствующие модули.
- Тесты backend используют Vitest: модульные тесты в `src/**/*.spec.ts`, e2e-тесты в `test/**/*.e2e-spec.ts` с `@nestjs/testing` и Supertest.
- Модули MUST взаимодействовать через публичные сервисы и MUST NOT обращаться к внутренностям другого модуля.
- Контроллеры MUST быть тонкими и делегировать логику сервисам. `UsersRepository` экспортируется из `UsersModule` для поиска пользователей из `ProjectsModule`.
- API — REST поверх JSON с префиксом `/api`. Глобально включён `ValidationPipe` с `whitelist`, `forbidNonWhitelisted` и `transform`. Глобальный `ApiExceptionFilter` нормализует ошибки к `{ statusCode, errorCode, message, details? }`, пишет в лог ошибки `5xx` и скрывает детали непредвиденных исключений. Создание и обновление проекта принимают JSON или `multipart/form-data` с одним файлом `cover`; загрузка изображения документа принимает `multipart/form-data` с `file` и `documentId`; `PUT /api/users/me/avatar` принимает один файл `avatar`.
- Переменные окружения валидируются при старте через `@nestjs/config` и Zod-схему в `src/config/env.ts`. `CORS_ORIGIN` задаёт разрешённые источники frontend. `JWT_SECRET` должен иметь длину не менее 32 байт. Учётные данные и ники seeder-а фиксированы в `src/prisma/seed-users.ts` и не читаются из окружения. Хранилище использует `S3_ENDPOINT`, `S3_REGION`, необязательные `S3_ACCESS_KEY` / `S3_SECRET_KEY` и `S3_BUCKET` (по умолчанию `nornis`).
- Эндпоинты состояния: `GET /api/health` — liveness, `GET /api/health/ready` проверяет подключение к базе и возвращает `503`, если база недоступна.
- Prisma 8 использует драйвер-адаптер PostgreSQL. Контракт лежит в `src/prisma/contract.prisma`, сгенерированные `contract.json` и `contract.d.ts` коммитятся в git; CLI настраивается в `prisma.config.ts`. Контракт определяет перечисления `Role`, `ProjectVisibility`, `ProjectPermission`, `DocumentType` и `DocumentSystemKey`, а также модели `User`, `Project`, `ProjectMember`, `RefreshToken`, `Document` и `DocumentImage`; `migrations/snapshots/` и `migrations/app/refs/db.json` отслеживают применённые снимки контракта. Миграция проектов добавляет таблицы проектов и заполняет `User.nickname` из локальной части email в нижнем регистре с числовым суффиксом при коллизиях. Миграция профиля добавляет nullable-поля `User.avatarKey` и `User.avatarMime`. Миграция документов добавляет таблицы `Document` и `DocumentImage` с каскадными связями для дочерних документов, документов проекта и изображений. Миграция системных разделов документов добавляет `Document.systemKey` с уникальным ограничением внутри проекта и заполняет три встроенных корневых раздела (`PROJECT_DESCRIPTION`, `ENVIRONMENT`, `PLOT`) для существующих проектов; создание проекта транзакционно создаёт те же разделы. Миграция иерархии и дат документов убирает `RULE` из ограничения типа и добавляет nullable date-only поля `Document.startDate` и `Document.endDate`. Модулю `prisma` принадлежат клиент (`db.ts`), жизненный цикл подключения, идемпотентное заполнение пользователей в `src/prisma/seed.ts` (`npm run db:seed`) и `migrations/`.

## Модель данных

Основные доменные сущности:

- `User` — владелец аккаунта и участник команды; имеет email, уникальный `nickname`, хеш пароля, роль `ADMIN` или `USER`, необязательные ключ и MIME-тип аватара в S3, временные метки и nullable `deletedAt` для мягкого удаления.
- `RefreshToken` — хешированный refresh-токен с метаданными семейства ротации, сроком действия, флагами использования и отзыва.
- `Project` — контейнер рабочего пространства, принадлежащий пользователю; имеет название, уникальный `slug`, описание, видимость `PUBLIC` или `PRIVATE`, необязательные ключ и MIME-тип обложки в S3, временные метки, участников, документы и изображения документов. Контент мира, персонажи и истории принадлежат проекту.
- `ProjectMember` — членство пользователя в проекте с сохранённым правом `READ` или `EDIT`; уникально для пары проект-пользователь.
- `Document` — иерархический узел контента проекта с необязательным родительским документом, `position` среди соседей, `DocumentType`, nullable `DocumentSystemKey`, отмечающим встроенные корневые разделы, необязательной пользовательской иконкой, названием, Markdown-содержимым, nullable date-only полями `startDate`/`endDate` для датированных типов и временными метками; дочерние документы и изображения удаляются каскадно. Типы родителя и потомка должны следовать иерархии проекта, встроенные разделы нельзя переименовать, переместить, сменить тип, иконку, даты или удалить, и они служат единственными корнями для новых документов, а документы `STORY`/`EVENT` требуют корректного диапазона дат.
- `DocumentImage` — метаданные загруженного изображения документа: владеющие проект и документ, ключ объекта S3, MIME-тип, размер в байтах и время создания.
- `Character` — запланированный контент проекта; будет принадлежать проекту и хранить характер, факты и особенности.
- `Story` — запланированный контент проекта; будет принадлежать проекту и ссылаться на персонажей, храня сгенерированные сюжеты и связанный контент.

Реализованные сущности и связи:

```mermaid
erDiagram
    USER ||--o{ PROJECT : owns
    USER ||--o{ PROJECT_MEMBER : participates
    PROJECT ||--o{ PROJECT_MEMBER : contains
    PROJECT ||--o{ DOCUMENT : contains
    PROJECT ||--o{ DOCUMENT_IMAGE : owns
    DOCUMENT ||--o{ DOCUMENT : has_children
    DOCUMENT ||--o{ DOCUMENT_IMAGE : embeds
    USER ||..o{ REFRESH_TOKEN : issues

    USER {
        int id PK
        string email UK
        string nickname UK
        string passwordHash
        Role role
        string avatarKey
        string avatarMime
        timestamp deletedAt
        timestamp createdAt
        timestamp updatedAt
    }
    REFRESH_TOKEN {
        string id PK
        string familyId
        string userId
        timestamp createdAt
        timestamp expiresAt
        timestamp familyExpiresAt
        timestamp usedAt
        boolean revoked
        json claims
    }
    PROJECT {
        int id PK
        int ownerId FK
        string title
        string slug UK
        string description
        ProjectVisibility visibility
        string coverImageKey
        string coverImageMime
        timestamp createdAt
        timestamp updatedAt
    }
    PROJECT_MEMBER {
        int id PK
        int projectId FK
        int userId FK
        ProjectPermission permission
        timestamp createdAt
    }
    DOCUMENT {
        int id PK
        int projectId FK
        int parentId FK
        int position
        DocumentType type
        DocumentSystemKey systemKey
        string icon
        string title
        string content
        date startDate
        date endDate
        timestamp createdAt
        timestamp updatedAt
    }
    DOCUMENT_IMAGE {
        int id PK
        int projectId FK
        int documentId FK
        string storageKey
        string mimeType
        int size
        timestamp createdAt
    }
```

`Character` и `Story` остаются запланированными и ещё не входят в схему базы данных. Точные поля, ограничения и связи определяются в спецификациях функций.

## Авторизация и доступ

- Поведение аутентификации описано в [Аутентификации и учётных записях](../specifications/auth/authentication). Обновление профиля, аватары и смена пароля описаны в [Профиле пользователя](../specifications/profile/profile). Учётные записи создаются только seeder-ом; публичная регистрация не предусмотрена.
- Backend использует first-party пакеты `@nestjs/authentication` и `@nestjs/authorization`. Access-токены — JWT на 15 минут; refresh-токены живут 30 дней, ротируются при обновлении и хранятся в PostgreSQL с обнаружением повторного использования и отзывом семейства. Валидация bearer загружает активного пользователя из базы при каждом запросе, поэтому изменения роли и мягкое удаление действуют сразу; роли не хранятся в claims токенов.
- Роли `ADMIN` и `USER` существуют и сейчас имеют одинаковый доступ через `UserPolicy`. Правила для отдельных ролей отложены.
- Мягкое удаление использует `User.deletedAt`; эндпоинтов или интерфейса удаления аккаунта пока нет.
- Поведение и контракты проектов описаны в [Рабочих пространствах проектов](../specifications/projects/project-workspaces). Публичные проекты доступны для чтения любому аутентифицированному пользователю; приватные проекты доступны только владельцу и участникам. Недоступные приватные проекты возвращают `project_not_found`. Только владелец может обновлять проект и управлять участниками. Права `READ` / `EDIT` проверяются при редактировании документов проекта.
- Поведение документов проекта описано в [Документах проекта](../specifications/documents/documents). Чтение документов следует доступу на чтение проекта; создание, обновление и удаление документов, а также загрузка изображений документов требуют владельца или участника с правом `EDIT`. Участники с правом `READ` видят документы только для чтения. Встроенные корневые разделы создаются вместе с проектом и не могут быть переименованы, перемещены, сменить тип, иконку или даты, либо удалены через обновление метаданных или запросы удаления, а их содержимое остаётся редактируемым. Новые документы требуют существующий родительский документ или раздел. Backend проверяет иерархию типов документов при создании и смене типа и требует корректные `startDate`/`endDate` для `STORY`/`EVENT`; отдача изображений проверяет доступ к владеющему проекту и возвращает `document_image_not_found`, если изображение или доступ недоступны.
- Инвайт-ссылки и приглашения по email отложены.

## Интеграции

- **ProxyAPI**: OpenAI-совместимый API по адресу `https://api.proxyapi.ru/v1`. Backend обращается к `/chat/completions` через абстракцию `AiProvider`. API-ключ, базовый URL и модель по умолчанию настраиваются переменными окружения. Модель можно переопределить для сравнения моделей.
- **S3-совместимое хранилище**: доступ через `storage` с `@aws-sdk/client-s3`. `StorageService` проверяет наличие настроенного бакета через `HeadBucket` / `CreateBucket` и предоставляет операции загрузки, скачивания и удаления. Обложки проектов хранятся как исходные байты по ключу `projects/<uuid>/cover.<ext>` и отдаются через аутентифицированный эндпоинт обложки проекта. Аватары пользователей хранятся по ключу `avatars/<userId>/<uuid>.<ext>` и отдаются через аутентифицированный эндпоинт аватара. Изображения документов хранятся по ключу `projects/<projectId>/documents/<uuid>.<ext>` и отдаются через аутентифицированный эндпоинт `GET /api/document-images/:imageId`. Локально Compose-сервис с именем `minio` запускает образ `pgsty/silo` — поддерживаемый MinIO-совместимый S3-сервер, поскольку публикация community-образов MinIO прекращена; S3-эндпоинты, учётные данные и настройки бакета остаются MinIO-совместимыми.
- **PostgreSQL 18**: доступ через Prisma 8.

## Инфраструктура

Docker Compose определяет четыре сервиса с development-таргетами и health-проверками:

| Сервис | Назначение | Локальный адрес |
| --- | --- | --- |
| `frontend` | Dev-сервер Nuxt | `http://localhost:3000` |
| `backend` | API NestJS с обновлением схемы Prisma при старте | `http://localhost:3001/api` |
| `postgres` | База данных PostgreSQL | `localhost:5432` |
| `minio` | S3-совместимое хранилище и консоль (`pgsty/silo`) | `localhost:9000`, консоль `localhost:9001` |

- У каждого приложения есть development-`Dockerfile` и `.dockerignore` в `project/frontend/` и `project/backend/`.
- Compose монтирует исходники для живой разработки и хранит `node_modules` и данные в именованных томах.
- `backend` ждёт готовности `postgres` и `minio`, запускает `npm run db:update` и `npm run db:seed`, затем Nest в watch-режиме.
- `frontend` ждёт готовности backend и получает `NUXT_PUBLIC_API_BASE`.
- Переменные окружения описаны в корневом `.env.example`; реальные секреты MUST NOT коммититься. Продакшен-инфраструктура пока не определена; см. [Деплой](../deploy/).

## Зависимые документы и ограничения

- [О проекте](../about) — продуктовый контекст и решения.
- [Спецификации](../specifications/) — поведение функций.
- [Деплой](../deploy/) — стратегия деплоя.
- [База агента](../foundation/) — процесс разработки и правила.
- Архитектура зафиксирована в обоих разделах `docs/en/architecture/` и `docs/ru/architecture/`.
