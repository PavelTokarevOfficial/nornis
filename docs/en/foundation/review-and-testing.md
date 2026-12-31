# Review and testing

This document describes how to verify changes before a task is completed.

## Testing

The agent MUST write or update automated tests for:

- new features on every affected part: frontend and backend;
- new logic;
- behavior changes;
- bug fixes;
- contract changes.

The agent MUST run the relevant automated tests before reporting a task as complete.

The agent MUST NOT skip automated tests without explicit developer approval for that task.

Tests MUST be derived from requirements, acceptance criteria and contracts. The agent MUST NOT adjust expected values, weaken assertions, skip tests or delete tests to make the current implementation pass.

If a test fails, the agent MUST verify whether the implementation or the test is wrong. The implementation MUST be fixed unless the requirement or the test itself is incorrect.

Tests MUST verify observable behavior and cover the main scenario, edge cases, errors and access restrictions where applicable. Tests SHOULD focus on behavior and contracts instead of implementation details. Manual verification SHOULD complement automated tests for user scenarios.

Frontend tests use Vitest with `@nuxt/test-utils`, `@vue/test-utils` and `happy-dom`. Backend tests use Vitest with `@nestjs/testing` and Supertest.

If test tooling for the affected area is not configured yet, the agent MUST report the gap and propose the minimal setup in the plan. Dependencies MUST be installed only after developer approval according to `.agents/rules/dependencies.md`.

## Testing Skills

Testing Skills are located in `.agents/skills/`:

| Skill | Area | Purpose |
| --- | --- | --- |
| `nestjs-testing` | Backend | NestJS unit, service and e2e tests with `@nestjs/testing`, Vitest and Supertest |
| `vitest` | Frontend and backend | Vitest configuration, API, mocking, fixtures, coverage and filtering |
| `vue-testing-best-practices` | Frontend | Vue component, composable, Pinia and E2E testing patterns with Vitest and Vue Test Utils |

## Review checklist

- The change solves the task and matches the requirements.
- The code is readable and does not contain unnecessary abstractions or duplication.
- Component responsibility boundaries are respected.
- Errors and exceptional situations are handled.
- There are no obvious security issues or leaked secrets.
- The change does not break existing scenarios.
- Automated tests are derived from requirements, added or updated and pass; manual checks cover user scenarios.
- Documentation and its diagrams are updated when behavior, data, states or architecture changed.

## Review comment format

Comments are best split into:

- **Blocking** — the task cannot be completed without fixing these.
- **Suggestions** — improvements that can be discussed separately.

Review is a discussion. If the author and the reviewer disagree, the developer makes the decision.
