# Nornis Backend

NestJS 12 modular monolith for the Nornis API. Project-wide docs live in [`docs/`](../../docs/en/architecture/index.md).

## Development

The intended way to run the backend is Docker Compose from the repository root:

```bash
docker compose up --build
```

For local runs without Docker, copy `.env.example` to `.env`, start PostgreSQL, and run:

```bash
npm install
npm run contract:emit
npm run db:update
npm run start:dev
```

The API is served under `/api`. Health endpoints:

- `GET /api/health` — liveness.
- `GET /api/health/ready` — readiness, including a database check.

## Checks

```bash
npm run build
npm run lint
npm test
npm run test:e2e
```

## Structure

- `src/<module>/` — one NestJS module per domain: `auth`, `users`, `worlds`, `characters`, `stories`, `ai`, `storage`.
- `src/prisma/` — Prisma 8 contract, generated client and NestJS module.
- `src/config/` — environment validation.
- `src/health/` — health endpoints.
- `migrations/` — Prisma migration snapshots and database refs.
