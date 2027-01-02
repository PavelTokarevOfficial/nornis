# Deployment

## Purpose

This section describes the project deployment strategy: environments, builds, releases and rollback.

## Scope

This section applies when choosing infrastructure and application publishing settings.

## Content

### Local development

Docker Compose launches four services: `frontend`, `backend`, `postgres` and `minio`. The `minio` service uses the MinIO-compatible Silo image (`pgsty/silo`); the service name and environment variables remain MinIO-compatible.

Local development infrastructure:

```mermaid
flowchart TB
    Browser["Developer browser"]

    subgraph Compose["Local Docker Compose"]
        Frontend["frontend :3000"]
        Backend["backend :3001<br/>db:update → db:seed (users, models) → start:dev"]
        Postgres[("postgres :5432")]
        Minio[("minio :9000 / :9001<br/>pgsty/silo")]

        Frontend -->|"API calls, starts after backend readiness"| Backend
        Backend -->|"Prisma, starts after postgres health"| Postgres
        Backend -->|"S3, starts after minio health"| Minio
    end

    ProxyAPI["ProxyAPI"]

    Browser --> Frontend
    Backend -->|"streaming AI /chat/completions and approved /images/generations"| ProxyAPI
```

1. Copy `.env.example` to `.env` and fill in local values. `PROXYAPI_API_KEY` may stay empty during development: the application starts and chat CRUD works, while sending AI messages returns `503 ai_not_configured` until a key is set. Replace `JWT_SECRET` outside local development.
2. Run `docker compose up --build`.
3. Open the frontend at `http://localhost:3000`, the backend liveness check at `http://localhost:3001/api/health`, and readiness at `http://localhost:3001/api/health/ready`.
4. The storage API is available at `http://localhost:9000` and its console at `http://localhost:9001`.
5. Sign in at `http://localhost:3000/app/login` with a seeded account: `admin@gmail.com` / `admin` or `user@gmail.com` / `user`.

On backend start, Compose applies the Prisma contract to the database with `npm run db:update` and runs the idempotent seeder with `npm run db:seed` before starting the NestJS watch server. The seeder creates missing seed accounts and AI models (two text models DeepSeek V4.1 Flash 1214 and cheaper DeepSeek V4 Flash, and four Qwen image models with purpose, quality and cost descriptions), skips existing accounts including soft-deleted ones, and skips existing model keys without modifying them. Both application services have Docker health checks; `docker compose ps` shows their status.

Docker Compose keeps each service's `node_modules` in a named volume (`frontend-node-modules` or `backend-node-modules`), so installing dependencies only on the host does not update the running application. After changing dependencies, run `docker compose exec -T frontend npm install && docker compose restart frontend` for the frontend, or `docker compose exec -T backend npm install && docker compose restart backend` for the backend, and verify that the service starts without missing-module errors and responds at its local URL. If the service container is not running, install inside a one-off container first, for example `docker compose run --rm --no-deps frontend npm install`, then start the service with `docker compose up -d --build`.

Local checks outside Docker:

```bash
# Frontend
cd project/frontend
npm test && npm run typecheck && npm run lint && npm run format:check && npm run steiger && npm run build

# Backend
cd project/backend
npm run build && npm run lint && npm test && npm run test:e2e
```

### Documentation publishing

GitHub Pages publishes the documentation from `.github/workflows/deploy.yml`. The workflow runs on pushes to `main` and on manual dispatch. The Pages source MUST be configured as GitHub Actions (`build_type: workflow`).

```mermaid
flowchart LR
    subgraph Repo["Repository"]
        Trigger["Push to main or manual dispatch"]
        Sources["docs/ sources"]
    end

    subgraph CI["GitHub Actions"]
        Build["npm ci<br/>npm run docs:build<br/>BASE_PATH set"]
        Artifact["Pages artifact"]
        Deploy["deploy-pages"]
        Build --> Artifact --> Deploy
    end

    subgraph Hosting["GitHub Pages"]
        Pages["Published documentation"]
    end

    Trigger --> Build
    Sources --> Build
    Deploy --> Pages
```

- Published documentation: `https://paveltokarevofficial.github.io/nornis/`.
- The workflow sets `BASE_PATH` for the repository path and builds VitePress to `docs/.vitepress/dist`.

### Environments

For the application, only the local development environment is defined. Production environment, application CI/CD and rollback strategy are not chosen yet. Documentation publishing uses GitHub Pages.

### Configuration

Environment variables are set in `.env`, which MUST NOT be committed. The template is stored in `.env.example`. Backend variables are additionally validated at startup from the schema in `project/backend/src/config/env.ts`; invalid values stop the container at boot. `JWT_SECRET` MUST be at least 32 bytes. Seed credentials are fixed in the seeder code and are not configured through environment variables. Docker Compose maps local Postgres and storage credentials into `DATABASE_URL` and `S3_*` variables for the backend container. AI uses `PROXYAPI_BASE_URL` (default `https://api.proxyapi.ru/v1`), optional `PROXYAPI_API_KEY`, optional `AI_MODEL` (default text model key `deepseek/deepseek-v4.1-flash-1214`, matched against `TEXT` rows of the seeded `AiModel` catalogue) and optional `AI_IMAGE_MODEL` (default image model key `qwen/qwen-image-2.1-turbo`, matched against `IMAGE` rows); users can select seeded text and image models separately in the chat header settings, and an empty key disables message sending and image approval with `503 ai_not_configured` without blocking startup.
