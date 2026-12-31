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

Open `http://localhost:3000`. Sign in at `/app/login` (English: `/en/app/login`) with a seeded account, then open `/app` (`/ru/app` and `/en/app` also work through i18n routing). The frontend session is stored in `localStorage`; see [`docs/en/specifications/auth/authentication.md`](../../docs/en/specifications/auth/authentication.md) for authentication behavior and [`docs/en/specifications/projects/project-workspaces.md`](../../docs/en/specifications/projects/project-workspaces.md) for project workspaces.

Nuxt DevTools is enabled in development. Run `npm run dev` and open it with `Shift + Option + D` (`Shift + Alt + D` on Windows/Linux).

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

- `app/` — Nuxt shell: `app/pages/` route files, `app/layouts/`, `app/plugins/` and `app/assets/`. Route files only compose FSD page components.
- `pages/` — FSD page slices: `landing`, `projects`, `login`, `project-detail`, `project-settings`, `project-members`.
- `widgets/` — FSD widgets: `project-shell` for the authenticated project layout and shared project-page state.
- `features/` — FSD feature slices: `auth`, `locale-switcher`, `theme-switcher`.
- `entities/` — FSD entities: `project` with project API, types, cards, covers and member avatars.
- `shared/` — shared API client (`api`), auth session (`session`), UI components (`ui`) and utilities (`lib`).
- `i18n/locales/` — Russian and English interface messages.
- `tests/nuxt/` — Nuxt-environment tests with Vitest and `@nuxt/test-utils`.
- `vitest.config.ts` — Vitest configuration.
- `steiger.config.ts` — standard Steiger FSD configuration.
