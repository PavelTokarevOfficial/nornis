# Nornis Frontend

Nuxt 4 application for Nornis: a public landing page and the web application. Project-wide docs live in [`docs/`](../../docs/en/architecture/index.md).

## Development

The intended way to run the frontend is Docker Compose from the repository root:

```bash
docker compose up --build
```

For a local run without Docker:

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. Sign in at `/app/login` (English: `/en/app/login`) with a seeded account, then open `/app` (`/ru/app` and `/en/app` also work through i18n routing). The frontend session is stored in `localStorage`; see [`docs/en/specifications/auth/authentication.md`](../../docs/en/specifications/auth/authentication.md) for behavior.

## Checks

```bash
npm test
npm run typecheck
npm run lint
npm run format:check
npm run steiger
npm run build
```

## Structure

- `app/pages/` — Nuxt routes: landing, `/app` application shell and `/app/login`.
- `app/features/` — FSD feature slices: `auth`, `locale-switcher` and `theme-switcher`.
- `app/shared/` — shared API client (`api`), auth session (`auth`), UI components (`ui`) and utilities (`lib`).
- `i18n/locales/` — Russian and English interface messages.
- `tests/nuxt/` — Nuxt-environment tests with Vitest and `@nuxt/test-utils`.
- `vitest.config.ts` — Vitest configuration.
- `steiger.config.ts` — Steiger FSD configuration adapted to Nuxt pages.
