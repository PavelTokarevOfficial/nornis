# Skills

Project-local AI Skills selected for the project's stack and architecture.

## Structure

```text
.agents/skills/
├── README.md
└── <skill-name>/
    ├── SKILL.md
    └── ...
```

## How skills are added

1. The developer confirms the technology stack and the application architecture for frontend and backend (for example, Feature-Sliced Design for frontend and a modular monolith for backend).
2. The agent determines which Skills are needed for the confirmed stack and architecture.
3. The agent checks whether matching Skills already exist in `.agents/skills/` or the current tool.
4. The agent finds suitable Skills and adds them to `.agents/skills/<skill-name>/`.
5. The agent records every added Skill in the registry below and reports what was added, why, and from which source.
6. If no suitable Skill is found, the agent reports the gap and proposes options (proceed without it, use an alternative, or create a project-local Skill). It must not substitute a Skill for another stack or architecture.

Confirmation of the stack and architecture is the approval to find and add matching Skills. Downloading general documentation, installing dependencies and changing the environment still require separate approval.

## Rules

- Match Skills to the confirmed technologies, versions and architecture; never reuse a Vue Skill for React or an FSD Skill for another frontend architecture.
- Prefer official or trusted sources. Verify the Skill contents and license before adding.
- Do not download everything: only Skills needed for the current stack and tasks.
- Do not mix Skills with internal project documentation (`docs/`) or general agent rules (`../rules/`).
- Keep this registry current when a Skill is added, updated or removed.

## Registry

| Skill | Stack / architecture | Purpose | Source | Version / commit | Added |
| --- | --- | --- | --- | --- | --- |
| `feature-sliced-design` | Frontend / FSD v2.1 | Layer structure, public APIs, import boundaries, cross-imports and migration rules for FSD | [feature-sliced/skills](https://github.com/feature-sliced/skills) | `1907d6c538d36724c3b36489660b561ba2e2e2bb` | 2026-12-30 |
| `shadcn-vue` | Frontend / shadcn-vue | Component selection, CLI, styling, composition and form rules | [unovue/shadcn-vue](https://github.com/unovue/shadcn-vue) (bundled with `shadcn-vue` CLI) | `2.9.0` | 2026-12-30 |
| `nestjs` | Backend / NestJS 12 | Project layout, modules, DI and current NestJS documentation entry points | [`@nestjs/skills`](https://www.npmjs.com/package/@nestjs/skills) | `0.1.4` | 2026-12-30 |
| `nestjs-feature` | Backend / NestJS 12 | Adding HTTP endpoints, modules, services, validation and error responses | [`@nestjs/skills`](https://www.npmjs.com/package/@nestjs/skills) | `0.1.4` | 2026-12-30 |
| `nestjs-auth` | Backend / NestJS 12 | Authentication, sessions, guards and authorization with first-party packages | [`@nestjs/skills`](https://www.npmjs.com/package/@nestjs/skills) | `0.1.4` | 2026-12-30 |
| `nestjs-testing` | Backend / NestJS 12 | Unit and e2e testing with `@nestjs/testing`, Vitest in ESM projects | [`@nestjs/skills`](https://www.npmjs.com/package/@nestjs/skills) | `0.1.4` | 2026-12-30 |
| `nestjs-production` | Backend / NestJS 12 | Configuration validation, health checks, logging, rate limiting and graceful shutdown | [`@nestjs/skills`](https://www.npmjs.com/package/@nestjs/skills) | `0.1.4` | 2026-12-30 |
| `prisma-8` | Data / Prisma 8 + PostgreSQL | Contracts, generated client, migrations, queries and runtime for Prisma 8 | `@prisma/orm-postgres` / `prisma` skill sync (`prisma/orm`, `prisma/skills`) | `8.0.1` (skill `2026-09-12`) | 2026-12-30 |
| `prisma-platform-core-concepts` | Data / Prisma Platform | Prisma Platform projects, environments, databases, buckets and CLI concepts; bundled reference, not required for the local MVP | `prisma` package skill sync | `8.0.1` (skill `2026.9.2`) | 2026-12-30 |
| `prisma-composer-core-concepts` | Data / Prisma Composer | Prisma Composer services, modules and local/deploy concepts; bundled reference, not used by the current stack | `prisma` package skill sync (`@prisma/composer`) | `0.47.0` (skill `2026.9.1`) | 2026-12-30 |
| `nuxt` | Frontend / Nuxt 4 family | Nuxt conventions, routing, data fetching, rendering modes and server features | [antfu/skills](https://github.com/antfu/skills) | `2026.11.5` | 2026-12-30 |
| `vue` | Frontend / Vue 3 | Vue 3 Composition API, `<script setup>` macros, reactivity and built-in components | [antfu/skills](https://github.com/antfu/skills) | `2026.9.25` | 2026-12-30 |
| `pinia` | Frontend / Pinia | Stores, getters, actions, composition patterns and Nuxt integration | [antfu/skills](https://github.com/antfu/skills) | `2026.9.25` | 2026-12-30 |
| `vitest` | Frontend and backend / Vitest 5 | Test configuration, API, mocking, fixtures, coverage, filtering and reporters | [antfu/skills](https://github.com/antfu/skills) | `2026.10.23` (`ede3e3c9619ba541bad4dd722d5d00cb492e8dff`) | 2026-12-30 |
| `vue-testing-best-practices` | Frontend / Vue 3 and Nuxt 4 | Component, composable, Pinia and E2E testing patterns with Vitest, Vue Test Utils and Playwright | [vuejs-ai/skills](https://github.com/vuejs-ai/skills) | `1.0.0` (`198f0cd8f7f9c0a3d9b566ccc16de6677519ee78`) | 2026-12-30 |

## Missing Skills

No verified matching Skill was found for these technologies; their official documentation and CLIs are used instead. A local Skill can be created later if a task requires project-specific guidance.

| Area | Gap | Current approach |
| --- | --- | --- |
| Tailwind CSS 4 | No verified dedicated Skill | Official Tailwind documentation and the `@tailwindcss/vite` setup |
| ESLint / Prettier | No verified project-matching Skill | Configs generated by `@nuxt/eslint` and installed Prettier |
| Docker / Docker Compose | No verified dedicated Skill | Official Docker documentation and the repository `docker-compose.yml` |
| ProxyAPI | No official Skill or dedicated documentation package | OpenAI-compatible API contract and ProxyAPI documentation; provider adapter will be designed in the AI specification |
| S3 / MinIO-compatible storage | No verified dedicated Skill | Official S3 API and storage server documentation |
| Nuxt test utilities | No verified dedicated Skill | Official Nuxt testing documentation and `@nuxt/test-utils`; component patterns come from the `vue-testing-best-practices` and `vitest` Skills |
