# Nornis Backend

NestJS 12 modular monolith for the Nornis API. Project-wide docs live in [`docs/`](../../docs/en/architecture/index.md).

## Development

The intended way to run the backend is Docker Compose from the repository root:

```bash
docker compose up --build
```

For local runs without Docker, copy `.env.example` to `.env`, set `JWT_SECRET`, start PostgreSQL, and run:

```bash
npm install
npm run contract:emit
npm run db:update
npm run db:seed
npm run start:dev
```

The API is served under `/api`. Health endpoints:

- `GET /api/health` — liveness.
- `GET /api/health/ready` — readiness, including a database check.

Authentication endpoints and behavior are documented in [`docs/en/specifications/auth/authentication.md`](../../docs/en/specifications/auth/authentication.md). Project workspace endpoints and behavior are documented in [`docs/en/specifications/projects/project-workspaces.md`](../../docs/en/specifications/projects/project-workspaces.md). `npm run db:seed` creates `admin@gmail.com` / `admin` (nickname `admin`) and `user@gmail.com` / `user` (nickname `user`) from credentials fixed in code; it is idempotent and does not modify or revive existing soft-deleted accounts.

## Checks

```bash
npm run build
npm run lint
npm test
npm run test:e2e
```

## Structure

- `src/<module>/` — one NestJS module per domain: `auth`, `users`, `projects`, `characters`, `stories`, `ai`, `storage`. `auth`, `users`, `projects` and `storage` implement authentication, account lookup, project workspaces and S3 object storage; `characters`, `stories` and `ai` are shells for future features.
- `src/common/` — global API error filter.
- `src/config/` — environment validation, including `JWT_SECRET`.
- `src/prisma/` — Prisma 8 contract, generated client, NestJS module, idempotent seeder (`seed.ts`, `seed-users.ts`) and database access.
- `src/health/` — health endpoints.
- `migrations/` — Prisma migration snapshots and database refs.
