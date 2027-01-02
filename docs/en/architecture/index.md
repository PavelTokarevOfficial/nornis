# Architecture

## Purpose

This document describes the repository structure, technology stack, application architecture, integrations and infrastructure. Feature behavior is described in [Specifications](../specifications/).

## Scope

The document applies to the code under `project/frontend/` and `project/backend/`, `docker-compose.yml` and external integrations.

## Current repository structure

```text
/
├── docs/               # documentation (VitePress + Mermaid, ru/en)
├── .agents/            # AI agent instructions, rules, checklists and Skills
├── project/
│   ├── frontend/       # Nuxt 4 application
│   └── backend/        # NestJS 12 application
├── docker-compose.yml  # local infrastructure and services
├── .env.example        # environment variable template
├── AGENTS.md
├── README.md
└── .gitignore
```

- `docs/` — internal project documentation.
- `.agents/` — agent rules, checklists and Skills in `.agents/skills/`.
- `project/frontend/` — client application.
- `project/backend/` — server application.
- `docker-compose.yml` — local Docker services.

## Stack

| Area | Technology |
| --- | --- |
| Frontend | Nuxt 4, Vue 3, TypeScript, Tailwind CSS, shadcn-vue, Pinia, VueUse, Lucide, `@nuxtjs/i18n`, `zod`, `vee-validate`, `@vee-validate/zod`, `vue-advanced-cropper`, Milkdown/Crepe (`@milkdown/crepe`, `@milkdown/kit`), `markdown-it` |
| Frontend quality | ESLint, Prettier, Steiger with `@feature-sliced/steiger-plugin`, Nuxt DevTools |
| Testing | Frontend: Vitest, `@nuxt/test-utils`, `@vue/test-utils`, `happy-dom`; backend: Vitest, `@nestjs/testing`, Supertest |
| Backend | NestJS 12, TypeScript, npm |
| Data | Prisma 8, PostgreSQL 18 |
| Storage | S3-compatible storage (MinIO-compatible Silo server locally) |
| AI | ProxyAPI OpenAI-compatible chat completions and approved image generation, database-backed text/image model catalogue with descriptions and separate per-chat model selection |
| Infrastructure | Docker, Docker Compose |

## System architecture

```mermaid
flowchart LR
    subgraph Client["Client (Nuxt 4)"]
        UI["Pages, widgets, features<br/>incl. workspace AI chat panel"]
        APIClient["shared/api<br/>bearer auth + retry + NDJSON"]
        Session["shared/session"]
        UI --> APIClient
        APIClient --> Session
    end

    subgraph Server["Backend (NestJS 12)"]
        Controllers["REST controllers<br/>/api"]
        Domain["Domain modules<br/>auth, users, projects, documents, storage"]
        AI["ai module<br/>chats, prompts, tools"]
        Prisma["Prisma 8"]
        Controllers --> Domain
        Domain --> AI
        AI --> Domain
        Domain --> Prisma
        AI --> Prisma
    end

    subgraph Infrastructure["Infrastructure"]
        Postgres[("PostgreSQL 18")]
        Storage[("S3-compatible storage")]
    end

    ProxyAPI["ProxyAPI<br/>OpenAI-compatible API"]

    APIClient -->|"JSON / multipart / NDJSON"| Controllers
    Prisma --> Postgres
    Domain --> Storage
    AI -->|"streaming /chat/completions and approved /images/generations"| ProxyAPI
```

## Frontend architecture

- Nuxt 4 `app/` is the Nuxt application directory configured as `srcDir`: routing stays in `app/pages/`, layouts in `app/layouts/`, Nuxt plugins in `app/plugins/`, and static assets in `app/assets/`. The Nuxt shell contains no FSD slices.
- Feature-Sliced Design (FSD) layers live at the frontend project root next to `app/`: `pages`, `widgets`, `features`, `entities`, `shared`. They are imported through the `~~/` root alias. The current implementation uses page slices (`landing`, `projects`, `login`, `project-detail`, `project-settings`, `project-members`, `document`, `profile`), widgets `app-shell` and `project-shell`, features (`auth`, `locale-switcher`, `theme-switcher`), entities `project` and `document`, and `shared` (`api`, `session`, `lib`, `ui`). Because Nuxt 4 reserves root `shared/` for app-server shared code and externalizes it from the server bundle, `nuxt.config.ts` points `dir.shared` to the unused `app/shared`, leaving root `shared/` to the FSD layer. Tailwind CSS v4 only scans automatically from the CSS file directory, so `app/assets/css/main.css` declares `@source` for `app` and every root FSD layer.
- Page slice `document` owns the document page and lazy Milkdown/Crepe editor; entity `entities/document` owns document types, presets, tree helpers, validation schemas, API requests, the `document-tree` Pinia store, the authenticated image proxy and the active document draft-flush registry; `widgets/project-shell` owns the project document tree in the sidebar and the workspace AI chat panel with its local `api`, `model` and `ui` segments. `ProjectPageLayout` mounts the AI panel through the `ProjectShell` side-panel slot, so the panel is available on every project page, sits beside page content without overlaying it, animates its width when opened or closed and receives the current document route context; it is rendered only for the owner and `EDIT` members. The panel opens on the chat list with creation and deletion actions, opens a chat by click or creation, and returns to the list from the back action in the chat header. A gear action in the open-chat header toggles a settings panel with separate localized text-model and image-model selectors loaded from the backend model catalogue, each showing the selected model's description and persisting its choice per chat; the composer renders no model selector and no keyboard-shortcut hint. A pending `generate_image` step renders a native shadcn-vue `Item` confirmation with Deny and Approve buttons, and approving updates the persisted step, refreshes the document tree and reloads the active document. Assistant replies and streamed assistant text render as sanitized Markdown through the shared `MarkdownContent` component and `renderMarkdown` helper, while user messages remain plain text.
- Nuxt route files in `app/pages/**` are thin adapters that import and render the corresponding page component from `~~/pages/<slice>`. They MUST NOT contain state, API calls, navigation, validation, error mapping or handlers.
- Page slices keep route-level composition in `ui`, page state and actions in `model`, and expose components through `index.ts`. Page-specific single-use dialogs, forms, schemas and composables live in their page slice; reusable multi-page actions live in `features`, the shared `/app` top bar and profile layout live in `widgets/app-shell`, and the shared project layout and project-page loading/access state live in `widgets/project-shell`.
- UI components in page, widget, feature and entity slices MUST only compose markup and bind reusable `model` composables. They MUST NOT call API clients, run timers, map API errors, manage asynchronous business logic or perform navigation themselves. Entity models own entity behavior such as cover blob loading and previews; page models own page actions, validation helpers and form schemas; feature models own feature actions and form schemas; widget models own shell behavior; `shared/ui/avatar` provides `UserAvatar` and authenticated avatar loading.
- Imports MUST flow from higher layers to lower layers only: `pages` → `widgets` → `features` → `entities` → `shared`. A lower layer MUST NOT import from a higher layer.
- Each slice exposes a public API through `index.ts`. Other slices MUST import only from that public API.
- The landing page uses SSR or SSG. The application routes under `/app` (and `/en/app`), including `/app/login`, `/app/project/:slug`, `/app/project/:slug/settings`, `/app/project/:slug/members`, `/app/project/:slug/docs/:documentId` and `/app/profile/info`, use client-side rendering (`ssr: false`). The document route key is scoped to the route and project slug, so switching documents keeps `ProjectShell` and the document page mounted while only the editor content changes.
- Interface locales are Russian (`ru`) and English (`en`), managed by `@nuxtjs/i18n` with messages in `i18n/locales/`. Russian is the default locale.
- Client state is managed by Pinia when stores are needed. Document tree summaries are cached per project slug in the `document-tree` Pinia store, and a successful document move replaces the cached list with normalized summaries from the server. Shared API access lives in `shared/api`; the authentication session lives in `shared/session` as reactive module state persisted in `localStorage`, contains the user's `id`, `email`, `nickname`, `role` and `avatarUrl`, accepts legacy stored sessions without `avatarUrl`, exposes an update helper for immediate profile synchronization and refreshes the cached user from `/auth/me` on client startup.
- The API client sends bearer authentication, serializes JSON and `FormData` bodies, parses structured API errors, rotates the refresh token once on `401` and exposes `request`, `requestBlob` and `streamNdjson` methods. `streamNdjson` consumes newline-delimited JSON events from AI message responses, supports `AbortSignal` for stopping generation and maps interrupted streams to a structured network or stream error. Project covers, user avatars and document images are fetched as authenticated blobs and rendered through object URLs; avatar object URLs are revoked on change and unmount, and the document image proxy caches per-URL object URLs and revokes them when the document page unmounts. The project-shell AI model loads the text and image model catalogue, persists separate per-chat selections, flushes the active document draft before sending, updates the document tree after mutating AI tool steps, approves or rejects pending image generations, refreshes the document tree and active document after approval, reloads an updated active document and navigates to the project page when the active document is deleted.
- Project forms validate with `zod` schemas through `vee-validate` and `@vee-validate/zod` and render fields with shadcn-vue `Form` components. Page and feature model segments own form schemas; `entities/project` owns the cover validation helpers and project UI, the `profile` page slice owns avatar validation and upload helpers, and `shared/ui/avatar` provides `UserAvatar` and authenticated avatar loading.
- UI components from shadcn-vue are source files under `shared/ui`; `components.json` maps the shadcn aliases to `~~/shared/ui` and `~~/shared/lib`.
- Steiger enforces the standard FSD rules on the root FSD layers; `steiger.config.ts` ignores the Nuxt `app/` directory and tooling files. `npm run steiger` reports no problems. Architecture checks MUST pass before merging frontend changes.
- Frontend tests use Vitest with `@nuxt/test-utils`, `@vue/test-utils` and `happy-dom`. Nuxt tests live in `tests/nuxt/` and run with `npm test`; `vitest.config.ts` configures the Nuxt test environment.
- Visual rules, shadcn-vue component workflow and light/dark theme conventions are defined in [UI style](./ui-style).

FSD layer import direction:

```mermaid
flowchart TD
    Routes["app/pages/**<br/>route adapters"] --> Pages["pages"]
    Pages --> Widgets["widgets"]
    Widgets --> Features["features"]
    Features --> Entities["entities"]
    Entities --> Shared["shared"]
```

## Backend architecture

The backend is a NestJS 12 modular monolith. Modules are split by domain:

| Module | Responsibility |
| --- | --- |
| `auth`, `users` | Login, JWT access and refresh tokens, authorization policy, user accounts, unique nicknames and nickname search, current-user profile updates, password changes and S3 avatars |
| `projects` | Project workspaces, slug generation, visibility, S3 cover uploads and owner-managed members |
| `documents` | Project document tree with virtual built-in sections backed by lazy `ProjectSection` rows, drag-and-drop moving and reordering, document types and Markdown content, S3 document image uploads and access-controlled image serving |
| `characters` | Characters linked to projects: personality, facts, features (future feature) |
| `stories` | Stories and plots linked to projects and characters (future feature) |
| `ai` | Workspace AI chats per project and user, database-backed text/image model catalogue with descriptions and separate per-chat selection, `AiProvider` abstraction and ProxyAPI adapter, system prompts, tool-call orchestration, explicit-request image generation with atomic approval/rejection, S3 storage through `DocumentsService` and delegation of document operations to `DocumentsService` |
| `storage` | S3-compatible storage client, bucket initialization and object operations |
| `prisma` | Prisma client lifecycle and database access |
| `health` | Liveness and readiness endpoints |
| `config` | Validated environment configuration |

- Domain modules live in `src/<module>/`. The `auth`, `users`, `projects`, `documents`, `ai` and `storage` modules contain implemented logic; `characters` and `stories` remain shells. Feature work adds controllers, services, DTOs and tests per module.
- Backend tests use Vitest: unit tests in `src/**/*.spec.ts`, e2e tests in `test/**/*.e2e-spec.ts` with `@nestjs/testing` and Supertest.
- Modules MUST interact through public services and MUST NOT reach into another module's internals.
- Controllers MUST be thin and delegate logic to services. `UsersRepository` is exported by `UsersModule` for user lookup from `ProjectsModule`.
- The API is REST under the `/api` prefix. `ValidationPipe` is enabled globally with `whitelist`, `forbidNonWhitelisted` and `transform`. A global `ApiExceptionFilter` normalizes errors to `{ statusCode, errorCode, message, details? }`, logs `5xx` errors and hides unexpected exception details. Project create and update accept JSON or `multipart/form-data` with a single `cover` file upload; document image upload accepts `multipart/form-data` with `file` and `documentId`; `PUT /api/users/me/avatar` accepts a single `avatar` file upload.
- Environment variables are validated at startup by `@nestjs/config` with a Zod schema in `src/config/env.ts`. `CORS_ORIGIN` controls allowed frontend origins. `JWT_SECRET` must be at least 32 bytes. Seed account credentials and nicknames are fixed in `src/prisma/seed-users.ts` and are not read from the environment. Storage uses `S3_ENDPOINT`, `S3_REGION`, optional `S3_ACCESS_KEY` / `S3_SECRET_KEY` and `S3_BUCKET` (default `nornis`). AI uses `PROXYAPI_BASE_URL` (default `https://api.proxyapi.ru/v1`), `PROXYAPI_API_KEY` (optional; an empty or missing value disables message sending and image approval with `503 ai_not_configured`), `AI_MODEL` (default text model key `deepseek/deepseek-v4.1-flash-1214`, matched against `TEXT` rows of the seeded `AiModel` catalogue) and `AI_IMAGE_MODEL` (default image model key `qwen/qwen-image-2.1-turbo`, matched against `IMAGE` rows).
- Health endpoints: `GET /api/health` is liveness and `GET /api/health/ready` checks database connectivity and returns `503` when the database is unavailable.
- Prisma 8 uses the PostgreSQL driver adapter. The contract is `src/prisma/contract.prisma` with emitted `contract.json` and `contract.d.ts` committed to git; `prisma.config.ts` configures the CLI. The contract defines enums `Role`, `ProjectVisibility`, `ProjectPermission`, `DocumentType`, `DocumentSystemKey`, `AiMessageRole`, `AiModelType` and `AiImageGenerationStatus`, and models `User`, `Project`, `ProjectSection`, `ProjectMember`, `RefreshToken`, `Document`, `DocumentImage`, `AiModel`, `AiChat`, `AiMessage` and `AiImageGeneration`; `migrations/snapshots/` and `migrations/app/refs/db.json` track applied contract snapshots. The projects migration adds project tables and backfills `User.nickname` from the lowercase email local part with a numeric suffix on collisions. The profile migration adds nullable `User.avatarKey` and `User.avatarMime` fields. The documents migration adds `Document` and `DocumentImage` tables with cascade relations for child documents, project documents and images. The document system sections migration added `Document.systemKey` and provisioned three built-in root rows; the document hierarchy and dates migration removes `RULE` from the type constraint and adds nullable date-only `Document.startDate` and `Document.endDate` fields. The virtual project sections migration adds the sparse `ProjectSection` table, replaces `Document.systemKey` with `Document.sectionKey`, makes `DocumentImage.documentId` nullable and adds `DocumentImage.sectionId`, deletes legacy `SECTION` rows with their cascaded subtrees and images, and attaches remaining root documents without `sectionKey` to `PROJECT_DESCRIPTION`; projects no longer insert section documents on creation. The AI chats migration adds `AiChat` and `AiMessage` tables with project/user indexes, chat indexes and cascade relations to projects, users and chats. The AI models migration adds the `AiModel` table with a unique `key` and `AiChat.modelId` as a nullable `AiModel` relation with `SET NULL` on delete and an index. The AI image generation migration adds `AiModel.type` (default `TEXT`) and `AiModel.description` (default empty string), `AiChat.imageModelId` as a nullable image-model relation with `SET NULL` on delete and an index, and the `AiImageGeneration` table with status, prompt, alt, target document, image id, error code, `SET NULL` links to image model and message, cascade chat relation and indexes. `prisma` owns the client (`db.ts`), connection lifecycle, idempotent account and model seeding in `src/prisma/seed.ts` (`npm run db:seed`, with `seed-users.ts` and `seed-models.ts`) and `migrations/`.

## Data model

The high-level domain entities are:

- `User` — account owner and team member; has an email, unique `nickname`, password hash, `ADMIN` or `USER` role, optional S3 avatar key and MIME type, timestamps and nullable `deletedAt` for soft deletion.
- `RefreshToken` — a hashed refresh token with rotation family metadata, expiry, usage and revocation flags.
- `Project` — the workspace container owned by a user; has a title, unique `slug`, description, `PUBLIC` or `PRIVATE` visibility, optional S3 cover key and MIME type, timestamps, members, sparse `ProjectSection` rows, documents and document images. World content, characters and stories belong inside a project.
- `ProjectMember` — membership of a user in a project with stored `READ` or `EDIT` permission; unique per project and user.
- `ProjectSection` — sparse storage for one of the three virtual built-in root sections, uniquely keyed by `(projectId, key)` with `key` in `PROJECT_DESCRIPTION`, `ENVIRONMENT`, `PLOT`; holds Markdown content and timestamps and is created lazily only when the section gets non-empty content or an image. Empty content-only rows are removed. Built-in sections are exposed by the API as virtual `SECTION` nodes with negative ids `-1`, `-2`, `-3` and never create `Document` rows.
- `Document` — hierarchical project content node with an optional parent document (`parentId`) for nested documents, nullable `sectionKey` placing top-level documents under a built-in virtual section, sibling `position` within `(parentId, sectionKey)`, `DocumentType`, title, Markdown content, nullable date-only `startDate`/`endDate` for dated types and timestamps; deleting a document explicitly removes the whole descendant subtree bottom-up in a transaction, while database relations cascade child documents and images as a safety net. Any selectable non-`SECTION` type may be created, moved or type-changed under any document or built-in section; `SECTION` is reserved for virtual built-in sections and cannot be stored as a user document. Built-in sections cannot be renamed, moved, type-changed, date-changed or deleted while their content remains editable, and `STORY`/`EVENT` documents require a valid date range.
- `DocumentImage` — metadata of an uploaded image: owning project, either `documentId` for a real document or `sectionId` for a built-in `ProjectSection`, S3 storage key, MIME type, byte size and creation time.
- `AiModel` — shared AI model catalogue row with a display `name`, unique provider `key` passed as the request `model`, `type` (`TEXT` or `IMAGE`, default `TEXT`) and `description` of purpose, quality trade-offs and ProxyAPI cost; models are created by the idempotent seeder and are not scoped to users or projects.
- `AiChat` — personal AI chat scoped to a project and user; has optional selected text and image `AiModel` rows (`modelId` and `imageModelId`, each set to `null` when a model is deleted), a default empty title, timestamps, messages and image-generation requests. A title is derived from the first message, chats are listed by `updatedAt` descending and deletion cascades to messages and image generations.
- `AiMessage` — persisted chat message with `USER` or `ASSISTANT` role, text content, persisted assistant reasoning, optional JSON array of tool steps, creation time and linked image generations.
- `AiImageGeneration` — pending or processed explicit-request image generation linked to a chat, optional assistant message and image model, with `stepId`, target document id, prompt, alt text, `PENDING`/`PROCESSING`/`APPROVED`/`REJECTED`/`FAILED` status, nullable inserted `DocumentImage.id` and sanitized error code.
- `Character` — planned project content; will belong to a project and store personality, facts and features.
- `Story` — planned project content; will belong to a project and reference characters, storing generated plots and related content.

Implemented entities and relationships:

```mermaid
erDiagram
    USER ||--o{ PROJECT : owns
    USER ||--o{ PROJECT_MEMBER : participates
    PROJECT ||--o{ PROJECT_MEMBER : contains
    PROJECT ||--o{ PROJECT_SECTION : stores
    PROJECT ||--o{ DOCUMENT : contains
    PROJECT ||--o{ DOCUMENT_IMAGE : owns
    PROJECT_SECTION ||--o{ DOCUMENT : groups_top_level
    PROJECT_SECTION ||--o{ DOCUMENT_IMAGE : embeds
    DOCUMENT ||--o{ DOCUMENT : has_children
    DOCUMENT ||--o{ DOCUMENT_IMAGE : embeds
    USER ||--o{ AI_CHAT : owns
    PROJECT ||--o{ AI_CHAT : contains
    AI_MODEL ||--o{ AI_CHAT : text_selected_for
    AI_MODEL ||--o{ AI_CHAT : image_selected_for
    AI_MODEL ||--o{ AI_IMAGE_GENERATION : used_for
    AI_CHAT ||--o{ AI_MESSAGE : contains
    AI_CHAT ||--o{ AI_IMAGE_GENERATION : requests
    AI_MESSAGE ||..o{ AI_IMAGE_GENERATION : links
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
    PROJECT_SECTION {
        int id PK
        int projectId FK
        DocumentSystemKey key
        string content
        timestamp createdAt
        timestamp updatedAt
    }
    DOCUMENT {
        int id PK
        int projectId FK
        int parentId FK
        DocumentSystemKey sectionKey
        int position
        DocumentType type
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
        int sectionId FK
        string storageKey
        string mimeType
        int size
        timestamp createdAt
    }
    AI_MODEL {
        int id PK
        string name
        string key UK
        AiModelType type
        string description
    }
    AI_CHAT {
        int id PK
        int projectId FK
        int userId FK
        int modelId FK
        int imageModelId FK
        string title
        timestamp createdAt
        timestamp updatedAt
    }
    AI_MESSAGE {
        int id PK
        int chatId FK
        AiMessageRole role
        string content
        string reasoning
        json steps
        timestamp createdAt
    }
    AI_IMAGE_GENERATION {
        int id PK
        int chatId FK
        int messageId FK
        int imageModelId FK
        string stepId
        int documentId
        string prompt
        string alt
        AiImageGenerationStatus status
        int imageId
        string errorCode
        timestamp createdAt
        timestamp updatedAt
    }
```

`Character` and `Story` remain planned and are not yet in the database schema. Exact fields, constraints and relationships are defined in feature specifications.

## Authentication and access

- Authentication behavior is defined in [Authentication and accounts](../specifications/auth/authentication). Profile updates, avatars and password changes are defined in [User profile](../specifications/profile/profile). Accounts are seed-only; public registration is not provided.
- The backend uses first-party `@nestjs/authentication` and `@nestjs/authorization`. Access tokens are 15-minute JWTs; refresh tokens live 30 days, rotate on refresh and are stored in PostgreSQL with reuse detection and family revocation. Bearer validation loads the active database user on every request, so role changes and soft deletion take effect immediately; roles are not stored in token claims.
- Roles `ADMIN` and `USER` exist and currently have identical access through `UserPolicy`. Role-specific rules are deferred.
- Soft deletion uses `User.deletedAt`; no account deletion endpoints or UI exist yet.
- Project behavior and contracts are defined in [Project workspaces](../specifications/projects/project-workspaces). Public projects are readable by any authenticated user; private projects are available only to the owner and members. Inaccessible private projects return `project_not_found`. Only the owner can update projects and manage members. `READ` / `EDIT` permissions are enforced for project document editing and moving.
- Project document behavior is defined in [Project documents](../specifications/documents/documents). Document reads follow project read access; creating, updating, moving and deleting documents and uploading document images require the owner or a member with `EDIT`. `READ` members view documents read-only. The three built-in root sections are virtual API nodes with negative ids backed by lazy `ProjectSection` rows and cannot be renamed, moved, type-changed, date-changed or deleted through metadata or deletion requests, while their content and images remain editable. New documents require exactly one target: an existing parent document or a built-in `sectionKey`. Any selectable non-`SECTION` type can be created, moved or type-changed under any document or built-in section. Edit users can move and reorder non-system documents by drag-and-drop in the sidebar; moves validate self/descendant cycles, missing targets and built-in protection while preserving document type, dates and subtree. The backend reserves `SECTION` for virtual built-in sections and requires valid `startDate`/`endDate` for `STORY`/`EVENT`; image serving checks access to the owning project and returns `document_image_not_found` when the image or access is unavailable.
- AI chat behavior is defined in [AI workspace chats](../specifications/ai/ai-chats). All AI endpoints require authentication, project access and owner or `EDIT` membership; `READ` members and public non-members receive `403 edit_forbidden`, and the AI panel is not mounted for them. Chats are personal to a project and user: another user's chat or a chat from another project returns `404 ai_chat_not_found`. Tool-driven document operations and approved image insertion delegate to `DocumentsService` and follow the same access, date and system-section rules as direct document editing. The model catalogue is shared and read through an edit-protected project endpoint; selecting the separate text and image models is scoped to the owner of the chat and stored on the chat. Deleting a model clears `AiChat.modelId` or `AiChat.imageModelId` without deleting chats. Chat deletion removes only the chat, its messages and image-generation records; approval requires chat ownership and atomically claims only a `PENDING` generation owned by that chat.
- Invite links and email invitations are deferred.

## Integrations

- **ProxyAPI**: OpenAI-compatible API at `https://api.proxyapi.ru/v1`. The backend `ProxyApiProvider` calls streaming `POST /chat/completions` for chat through the `AiProvider` abstraction, parses SSE content and tool-call deltas and exposes tool definitions for document operations and image generation. Approved image requests use `POST /images/generations` with `b64_json`; no image generation call happens before explicit approval. The frontend never calls ProxyAPI directly: it calls backend AI endpoints, consumes an NDJSON event stream that carries text deltas, tool steps and persisted messages, and calls approve or reject endpoints for pending images. `PROXYAPI_API_KEY` is optional at startup; when empty or missing, the backend starts and serves chat CRUD but message sending or image approval returns `503 ai_not_configured`. The base URL is `PROXYAPI_BASE_URL`. Chat requests use the `key` of the chat's selected `TEXT` `AiModel`; unset, deleted or wrong-type selections fall back to the seeded `TEXT` model matching `AI_MODEL` (default `deepseek/deepseek-v4.1-flash-1214`), and a missing effective text model returns `503 ai_model_not_configured`. Approved images use the chat's selected `IMAGE` `AiModel`, falling back to the seeded `IMAGE` model matching `AI_IMAGE_MODEL` (default `qwen/qwen-image-2.1-turbo`), and return `503 ai_image_model_not_configured` when no effective image model exists. The idempotent seeder creates two text models (DeepSeek V4.1 Flash 1214 and cheaper DeepSeek V4 Flash) and four Qwen image models with purpose, quality and cost descriptions; users select text and image models separately from gear settings in the chat header. Automated tests replace the provider through the `AI_PROVIDER` token and never call the real ProxyAPI.
- **S3-compatible storage**: accessed through `storage` using `@aws-sdk/client-s3`. `StorageService` ensures the configured bucket exists with `HeadBucket` / `CreateBucket` and provides upload, download and delete operations. Project covers are stored as original bytes under `projects/<uuid>/cover.<ext>` and served through the authenticated project cover endpoint. User avatars are stored under `avatars/<userId>/<uuid>.<ext>` and served through the authenticated avatar endpoint. Uploaded and AI-generated document images are stored under `projects/<projectId>/documents/<uuid>.<ext>` as `DocumentImage` records and served through the authenticated `GET /api/document-images/:imageId` endpoint; generated images are inserted into the target document only as Markdown links at the beginning of its content. Locally the Compose service named `minio` runs the `pgsty/silo` image, a maintained MinIO-compatible S3 server, because upstream MinIO community images are no longer published; S3 endpoints, credentials and bucket configuration stay MinIO-compatible.
- **PostgreSQL 18**: accessed through Prisma 8.

## Infrastructure

Docker Compose defines four services with development targets and health checks:

| Service | Purpose | Local address |
| --- | --- | --- |
| `frontend` | Nuxt development server | `http://localhost:3000` |
| `backend` | NestJS API with Prisma schema update on start | `http://localhost:3001/api` |
| `postgres` | PostgreSQL database | `localhost:5432` |
| `minio` | S3-compatible storage and console (`pgsty/silo`) | `localhost:9000`, console `localhost:9001` |

- Each application has a development `Dockerfile` and `.dockerignore` under `project/frontend/` and `project/backend/`.
- Compose mounts source directories for live development and keeps `node_modules` and data in named volumes.
- `backend` waits for `postgres` and `minio` health, runs `npm run db:update` and `npm run db:seed` (creating missing seed accounts and AI models), then starts Nest in watch mode.
- `frontend` waits for backend readiness and receives `NUXT_PUBLIC_API_BASE`.
- Environment variables are described in the root `.env.example`; real secrets MUST NOT be committed. Production infrastructure is not defined yet; see [Deploy](../deploy/).

## Dependencies and constraints

- [About project](../about) — product context and decisions.
- [Specifications](../specifications/) — feature behavior.
- [Deploy](../deploy/) — deployment strategy.
- [Agent Foundation](../foundation/) — development process and rules.
- The architecture is recorded in both `docs/en/architecture/` and `docs/ru/architecture/`.
