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

Open `http://localhost:3000`. The application shell is available at `/app` (`/ru/app` and `/en/app` also work through i18n routing).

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

- `app/pages/` — Nuxt routes: landing and `/app` application shell.
- `app/features/` — FSD feature slices, such as `locale-switcher` and `theme-switcher`.
- `app/shared/` — shared UI and utilities, including shadcn-vue components.
- `i18n/locales/` — Russian and English interface messages.
- `tests/nuxt/` — Nuxt-environment tests with Vitest and `@nuxt/test-utils`.
- `vitest.config.ts` — Vitest configuration.
- `steiger.config.ts` — Steiger FSD configuration adapted to Nuxt pages.
