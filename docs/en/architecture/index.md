# Architecture

## Purpose

This document describes the repository structure, technology stack, application architecture, integrations and infrastructure. Feature behavior is described in [Specifications](../specifications/).

## Scope

The document applies to the code under `project/frontend/` and `project/backend/`, `docker-compose.yml` and external integrations.

## Current repository structure

```text
/
├── docs/               # documentation (VitePress, ru/en)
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
| Frontend | Nuxt 4, Vue 3, TypeScript, Tailwind CSS, shadcn-vue, Pinia, VueUse, Lucide, `@nuxtjs/i18n` |
| Frontend quality | ESLint, Prettier, Steiger with `@feature-sliced/steiger-plugin` |
| Testing | Frontend: Vitest, `@nuxt/test-utils`, `@vue/test-utils`, `happy-dom`; backend: Vitest, `@nestjs/testing`, Supertest |
| Backend | NestJS 12, TypeScript, npm |
| Data | Prisma 8, PostgreSQL 18 |
| Storage | S3-compatible storage (MinIO-compatible Silo server locally) |
| AI | ProxyAPI OpenAI-compatible API, configurable model |
| Infrastructure | Docker, Docker Compose |

## Frontend architecture

- Nuxt 4 `app/` remains the native application root. Routing stays in `app/pages/`, layouts in `app/layouts/`, Nuxt plugins and middleware in their standard directories.
- Feature-Sliced Design (FSD) layers are placed inside `app/`: `pages` (thin Nuxt route files), `widgets`, `features`, `entities`, `shared`. The current implementation uses `pages`, `features` (`auth`, `locale-switcher`, `theme-switcher`) and `shared` (`api`, `auth`, `lib`, `ui`); `widgets` and `entities` are added when a feature needs them.
- Imports MUST flow from higher layers to lower layers only: `pages` → `widgets` → `features` → `entities` → `shared`. A lower layer MUST NOT import from a higher layer.
- Each slice exposes a public API through `index.ts`. Other slices MUST import only from that public API.
- The landing page uses SSR or SSG. The application routes under `/app` (and `/en/app`) use client-side rendering (`ssr: false`).
- Interface locales are Russian (`ru`) and English (`en`), managed by `@nuxtjs/i18n` with messages in `i18n/locales/`. Russian is the default locale.
- Client state is managed by Pinia when stores are needed. Shared API access lives in `shared/api`; the authentication session lives in `shared/auth` as reactive module state persisted in `localStorage`.
- UI components from shadcn-vue are source files under `app/shared/ui`; `components.json` maps the shadcn aliases to `@/shared/ui` and `@/shared/lib`.
- Steiger works on the selected layout: `steiger.config.ts` adapts FSD checks to Nuxt file-based pages in `app/pages`, and `npm run steiger` reports no problems. Architecture checks MUST pass before merging frontend changes.
- Frontend tests use Vitest with `@nuxt/test-utils`, `@vue/test-utils` and `happy-dom`. Nuxt tests live in `tests/nuxt/` and run with `npm test`; `vitest.config.ts` configures the Nuxt test environment.
- Visual rules, shadcn-vue component workflow and light/dark theme conventions are defined in [UI style](./ui-style).

## Backend architecture

The backend is a NestJS 12 modular monolith. Modules are split by domain:

| Module | Responsibility |
| --- | --- |
| `auth`, `users` | Login, JWT access and refresh tokens, authorization policy, user accounts |
| `worlds` | Worlds, rules and lore, visibility, members, invite links |
| `characters` | Characters linked to worlds: personality, facts, features |
| `stories` | Stories and plots linked to worlds and characters |
| `ai` | AI provider abstraction, ProxyAPI adapter, system prompts, generation orchestration |
| `storage` | S3-compatible file storage |
| `prisma` | Prisma client lifecycle and database access |
| `health` | Liveness and readiness endpoints |
| `config` | Validated environment configuration |

- Domain modules live in `src/<module>/`. `auth` and `users` currently contain implemented authentication logic; the other feature modules contain shells without feature logic. Feature work adds controllers, services, DTOs and tests per module.
- Backend tests use Vitest: unit tests in `src/**/*.spec.ts`, e2e tests in `test/**/*.e2e-spec.ts` with `@nestjs/testing` and Supertest.
- Modules MUST interact through public services and MUST NOT reach into another module's internals.
- Controllers MUST be thin and delegate logic to services.
- The API is REST over JSON under the `/api` prefix. `ValidationPipe` is enabled globally with `whitelist`, `forbidNonWhitelisted` and `transform`. A global `ApiExceptionFilter` normalizes errors to `{ statusCode, errorCode, message, details? }`, logs `5xx` errors and hides unexpected exception details. DTO validation is added with feature endpoints.
- Environment variables are validated at startup by `@nestjs/config` with a Zod schema in `src/config/env.ts`. `CORS_ORIGIN` controls allowed frontend origins. `JWT_SECRET` must be at least 32 bytes. Seed account credentials are fixed in `src/prisma/seed-users.ts` and are not read from the environment.
- Health endpoints: `GET /api/health` is liveness and `GET /api/health/ready` checks database connectivity and returns `503` when the database is unavailable.
- Prisma 8 uses the PostgreSQL driver adapter. The contract is `src/prisma/contract.prisma` with emitted `contract.json` and `contract.d.ts` committed to git; `prisma.config.ts` configures the CLI. The current contract defines `Role`, `User` and `RefreshToken`; `migrations/snapshots/` and `migrations/app/refs/db.json` track applied contract snapshots. `prisma` owns the client (`db.ts`), connection lifecycle, idempotent user seeding in `src/prisma/seed.ts` (`npm run db:seed`) and `migrations/`.

## Data model

The high-level domain entities are:

- `User` — account owner and team member; has an email, password hash, `ADMIN` or `USER` role, timestamps and nullable `deletedAt` for soft deletion.
- `RefreshToken` — a hashed refresh token with rotation family metadata, expiry, usage and revocation flags.
- `World` — a fictional universe owned by a user; has visibility (`public` or `private`), rules, lore, members and invite links.
- `Character` — belongs to a world; stores personality, facts and features.
- `Story` — belongs to a world and references characters; stores generated plots and related content.

Exact fields, constraints and relationships are defined in feature specifications.

## Authentication and access

- Authentication behavior is defined in [Authentication and accounts](../specifications/auth/authentication). Accounts are seed-only; public registration is not provided.
- The backend uses first-party `@nestjs/authentication` and `@nestjs/authorization`. Access tokens are 15-minute JWTs; refresh tokens live 30 days, rotate on refresh and are stored in PostgreSQL with reuse detection and family revocation. Bearer validation loads the active database user on every request, so role changes and soft deletion take effect immediately; roles are not stored in token claims.
- Roles `ADMIN` and `USER` exist and currently have identical access through `UserPolicy`. Role-specific rules are deferred.
- Soft deletion uses `User.deletedAt`; no account deletion endpoints or UI exist yet.
- Worlds are public or private. Public worlds are readable by any authenticated user. Private worlds are available only to the owner, members and users who accept an invite link.
- Invite links use unique tokens. Email delivery is out of scope for MVP.

## Integrations

- **ProxyAPI**: OpenAI-compatible API at `https://api.proxyapi.ru/v1`. The backend calls `/chat/completions` through the `AiProvider` abstraction. The API key, base URL and default model are configured through environment variables. The model can be overridden to compare models.
- **S3-compatible storage**: accessed through the `storage` module using environment configuration. Locally the Compose service named `minio` runs the `pgsty/silo` image, a maintained MinIO-compatible S3 server, because upstream MinIO community images are no longer published; S3 endpoints, credentials and bucket configuration stay MinIO-compatible.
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
- `backend` waits for `postgres` and `minio` health, runs `npm run db:update` and `npm run db:seed`, then starts Nest in watch mode.
- `frontend` waits for backend readiness and receives `NUXT_PUBLIC_API_BASE`.
- Environment variables are described in the root `.env.example`; real secrets MUST NOT be committed. Production infrastructure is not defined yet; see [Deploy](../deploy/).

## Dependencies and constraints

- [About project](../about) — product context and decisions.
- [Specifications](../specifications/) — feature behavior.
- [Deploy](../deploy/) — deployment strategy.
- [Agent Foundation](../foundation/) — development process and rules.
- The architecture is recorded in both `docs/en/architecture/` and `docs/ru/architecture/`.
