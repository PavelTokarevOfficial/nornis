# Authentication and accounts

Status: Implemented

## Problem and goal

The application needs authenticated access and a way to identify users before projects and their content are implemented. The feature provides seed-only accounts, sign-in, token refresh with rotation, sign-out and protection of application routes.

## Scope

The feature applies to backend `auth`, `users` and `prisma` modules, frontend `shared/session`, `shared/api`, `features/auth`, page slice `login` and the login route, the seed command and local Compose startup. Project workspaces and authenticated application navigation are described in [Project workspaces](../projects/project-workspaces). Profile editing, avatars and password changes are described in [User profile](../profile/profile).

Public registration, password recovery, account deletion endpoints and role-specific behavior are out of scope.

## Requirements

- Accounts MUST be created only by the seeder. Public registration and a `register` endpoint or UI MUST NOT exist.
- Every user MUST have a unique required nickname. `PublicUser` in login, `/api/auth/me` and profile responses MUST include it. Nicknames identify users in project member search. `PublicUser` MUST also include `avatarUrl` (`string | null`).
- Every user MUST have a role: `ADMIN` or `USER`. `ADMIN` and `USER` currently have identical access; role-specific rules are deferred.
- The access token MUST be a JWT with a 15-minute lifetime. The login and refresh responses MUST include `expiresIn: 900`.
- The refresh token MUST have a 30-day lifetime and rotate on every successful refresh. Each login starts a token family whose absolute lifetime is 30 days.
- JWT bearer validation MUST load the current active database user on every authenticated request. Role changes and soft deletion MUST take effect without waiting for the access token to expire.
- Soft deletion MUST use the nullable `User.deletedAt` field. Soft-deleted users MUST NOT sign in or pass token validation. This feature MUST NOT expose deletion endpoints or UI.
- Failed sign-in for an unknown email, a wrong password and a soft-deleted user MUST return the same `401` response.
- API errors MUST use one structured response shape and MUST NOT expose secrets, password hashes or internal exception details.
- The seeder MUST create `admin@gmail.com` (`ADMIN`, nickname `admin`) with password `admin` and `user@gmail.com` (`USER`, nickname `user`) with password `user`. The seed credentials and nicknames MUST be defined in code and MUST NOT be read from environment variables.
- Re-running the seeder MUST NOT modify existing accounts, including soft-deleted accounts; it MUST NOT clear `deletedAt` or change nicknames.
- Migration MUST backfill nicknames for existing users before enforcing non-null and uniqueness. The backfill uses the lowercased email local part and appends `-1`, `-2`, ... suffixes for duplicate local parts in ascending `id` order.
- The `JWT_SECRET` environment variable MUST be at least 32 bytes and is validated at startup.
- The frontend MUST provide localized Russian and English sign-in and sign-out, show loading and error states, protect `/app` routes, and keep the signed-in user's `nickname`, `email`, `role` and `avatarUrl` in the session. Role MUST NOT change available actions yet.
- The login page MUST NOT have a header and MUST provide a back-to-landing control. The login form is temporarily prefilled with the development admin credentials `admin@gmail.com` / `admin` during development. Authenticated `/app` and project routes and their navigation are defined in [Project workspaces](../projects/project-workspaces).
- The frontend session MUST persist in `localStorage` under the `nornis-auth` key. Moving tokens to `httpOnly` cookies is deferred; the XSS risk is accepted for the current stage.
- On client startup with a stored session, the frontend MUST call `GET /api/auth/me` and update the cached user (`id`, `email`, `nickname`, `role`, `avatarUrl`) while keeping the tokens. Stored sessions without `avatarUrl` MUST stay accepted and normalize it to `null`. Network failures MUST keep the cached session; rejected authentication follows the API client session-clearing rules.
- On `401` from a protected API call, the frontend MUST rotate the refresh token once, retry the original request once and share one refresh request between concurrent calls. If refresh is rejected, the frontend MUST clear the local session.

## User scenarios

Main sign-in, authenticated request, refresh and sign-out interactions:

```mermaid
sequenceDiagram
    actor User
    participant Page as Login page
    participant API as API client
    participant Auth as Backend auth
    participant DB as PostgreSQL

    User->>Page: Submit email and password
    Page->>API: POST /api/auth/login
    API->>Auth: Credentials
    Auth->>DB: Find active user by email
    DB-->>Auth: User row
    Auth->>Auth: Verify password and issue tokens
    Auth->>DB: Store hashed refresh token
    Auth-->>API: 200 LoginResponse
    API-->>Page: 200 LoginResponse
    Page->>Page: Save session
    Page-->>User: Redirect to /app

    API->>Auth: Protected request with bearer token
    Auth->>DB: Load active user and check deletedAt
    DB-->>Auth: Active user
    Auth-->>API: 200 PublicUser or 401

    API->>Auth: POST /api/auth/refresh on 401
    Auth->>DB: Mark token used and store replacement
    Auth-->>API: 200 TokenPair
    API->>Auth: Retry original request once
    Note over API: Concurrent 401 responses share one refresh request

    User->>Page: Sign out
    Page->>API: POST /api/auth/logout
    API->>Auth: Current refresh token
    Auth->>DB: Revoke token family
    Auth-->>API: 204
    API-->>Page: 204
    Page->>Page: Clear local session
    Note over Page: Local session is cleared even when logout fails
    Page-->>User: Redirect to localized login
```

### Sign in

1. Open `/app/login` or `/en/app/login`. The page has no header and shows a back-to-landing control; the form is temporarily prefilled with `admin@gmail.com` / `admin`.
2. Enter the email and password of a seeded account.
3. Submit the form. The submit button is disabled and shows a loading label while the request is in progress.
4. On success, store the session and navigate to the localized `/app` or `/en/app` page.
5. The browser opens the `/app` projects page. The user menu shows the signed-in nickname, email and avatar and provides a link to the profile and sign-out.

### Protected application page

- A visitor with a stored session can open `/app`, nested project routes or their `/en/app` counterparts.
- A visitor without a session is redirected to `/app/login` or `/en/app/login`.
- An authenticated visitor opening the login page is redirected to `/app` or `/en/app`.

### Session refresh and expiration

- When a protected request returns `401` and a refresh token is available, the API client calls `POST /api/auth/refresh`, saves the rotated token pair and retries the original request once.
- Concurrent `401` responses share one refresh request, because presenting the same refresh token twice is treated as token reuse.
- When refresh is rejected or returns a malformed payload, the local session is cleared.
- When refresh fails because of a network error, the local session is kept for a later attempt.

### Sign out

1. Select sign-out in the user menu on `/app` or in a project sidebar.
2. The frontend sends the current refresh token to `POST /api/auth/logout`.
3. The local session is cleared and the visitor is redirected to the localized login page even if the logout request fails.

### Rejected access

- Unknown email, wrong password and soft-deleted user all return `invalid_credentials`.
- Missing bearer credentials return `missing_credentials` with a Bearer challenge.
- Invalid or expired access tokens and access tokens of soft-deleted users return `unauthorized`.
- Invalid, expired, revoked or already-used refresh tokens return `unauthorized`.
- Presenting an already-used refresh token revokes its whole token family.

### Seeding

- Compose runs `npm run db:seed` after `npm run db:update`.
- The seeder defines both accounts with fixed credentials and nicknames in code: `admin@gmail.com` / `admin` with nickname `admin` and role `ADMIN`, and `user@gmail.com` / `user` with nickname `user` and role `USER`.
- The first run creates both accounts and logs created emails.
- Subsequent runs skip existing accounts, including soft-deleted ones, and preserve their password, role, nickname and `deletedAt`.
- The nickname migration backfills existing users before adding the non-null unique constraint: the nickname is the lowercased email local part, and duplicate local parts receive `-1`, `-2`, ... suffixes in ascending `id` order.

## Business logic

- Login normalizes the email by trimming and lowercasing before the lookup. Password verification uses the first-party `@nestjs/authentication` `PasswordHasher`; a password hash requiring rehash is updated after successful verification.
- Successful login issues a JWT access token and a new refresh-token family. Failed login issues no tokens.
- Token claims do not include the user role. Authorization receives the current user loaded from the database.
- Refresh tokens are stored as SHA-256 hashed identifiers, never as raw values. Each record stores its family identifier, user identifier, creation and expiry times, absolute family expiry, optional `usedAt`, `revoked` flag and JSONB claims.
- Refresh rotation atomically marks the presented token as used and creates a replacement in the same family. Presenting a used token revokes the family. Expired-family records are removed during token storage.
- Logout revokes the token family of the presented refresh token and affects no other families of the same user. Logout with an unknown or malformed refresh token succeeds as a `204` no-op.
- Refresh validates that the token owner is still an active user. A soft-deleted user cannot refresh tokens.
- The `UserPolicy.access` authorization policy allows both `ADMIN` and `USER` and denies unauthenticated users. Both roles currently have the same capabilities through this policy.
- The seeder checks each seeded email before creating an account. Accounts, nicknames and passwords are fixed constants in code; no seed credential environment variables are read. Existing rows are skipped without updating fields, including nickname and `deletedAt`. Password hashing happens only for accounts that are created.
- On the frontend, the session contains `accessToken`, `refreshToken` and `{ id, email, nickname, role, avatarUrl }`. Stored session data is validated before use; malformed stored data is removed. On client startup, a stored session refreshes its cached user from `/api/auth/me` without replacing the token pair, so database changes to nickname, email or role are reflected after reload.
- The frontend API client adds `Authorization: Bearer <accessToken>` when a session exists, serializes JSON bodies, parses structured API errors, returns `undefined` for `204` responses and wraps network failures as `network_error`. It does not automatically retry login or refresh requests.

Refresh token record lifecycle:

```mermaid
stateDiagram-v2
    [*] --> Active: login issues token
    Active --> Used: successful refresh
    Active --> Revoked: logout
    Active --> Expired: 30-day family expiry
    Used --> Revoked: reuse detected
    Used --> Expired: 30-day family expiry
    Revoked --> [*]
    Expired --> [*]
```

## API contracts

The API base path is `/api`. All error responses use the shared envelope described below.

| Method | Path | Auth | Request body | Success |
| --- | --- | --- | --- | --- |
| `POST` | `/api/auth/login` | Public | `{ "email": string, "password": string }` | `200` with `LoginResponse` |
| `POST` | `/api/auth/refresh` | Public | `{ "refreshToken": string }` | `200` with `TokenPair` |
| `POST` | `/api/auth/logout` | Public | `{ "refreshToken": string }` | `204` with an empty body |
| `GET` | `/api/auth/me` | Bearer token | None | `200` with `PublicUser` |

Health endpoints (`GET /api/health`, `GET /api/health/ready`) remain public.

### Login request validation

- `email` MUST be a valid email string of at most 320 characters.
- `password` MUST be a non-empty string of at most 4096 characters.
- Unknown fields are rejected.

### Error responses

```json
{
  "statusCode": 400,
  "errorCode": "validation_failed",
  "message": "Validation failed",
  "details": {
    "fields": [
      {
        "field": "email",
        "messages": ["email must be an email"]
      }
    ]
  }
}
```

| Status | `errorCode` | When |
| --- | --- | --- |
| `400` | `validation_failed` | Request body or field validation fails |
| `401` | `invalid_credentials` | Login for unknown email, wrong password or soft-deleted user |
| `401` | `missing_credentials` | Protected endpoint without bearer credentials |
| `401` | `unauthorized` | Invalid or expired access token, soft-deleted access-token user, or invalid, expired, revoked or reused refresh token |
| `403` | `forbidden` | Authorization policy denies an authenticated user |
| `500` | `internal_error` | Unexpected server error; details are logged server-side and hidden from the response |

Protected endpoints MUST include a `WWW-Authenticate: Bearer` challenge when authentication fails. Validation failures return per-field messages in `details.fields`.

## Data formats

### User

| Field | Type | Rules |
| --- | --- | --- |
| `id` | integer | Primary key, auto-incremented |
| `email` | string | Unique, stored lowercase; soft-deleted rows keep the unique value |
| `nickname` | string | Unique and required; stored as text and used for member search and display |
| `passwordHash` | string | Password hash; never returned by the API |
| `role` | enum | `ADMIN` or `USER`, default `USER` |
| `avatarKey` | string or `null` | S3 object key for the user's avatar |
| `avatarMime` | string or `null` | Stored avatar MIME type |
| `deletedAt` | timestamp or `null` | Soft-deletion marker; `null` means active |
| `createdAt`, `updatedAt` | timestamp | Creation and update times |

`PublicUser` is the API representation:

```json
{
  "id": 1,
  "email": "user@gmail.com",
  "nickname": "user",
  "role": "USER",
  "avatarUrl": "/users/1/avatar?v=1767225600000"
}
```

### RefreshToken

| Field | Type | Rules |
| --- | --- | --- |
| `id` | string | Primary key; SHA-256 base64url hash of the raw token |
| `familyId` | string | Groups tokens issued from one login |
| `userId` | string | Logical reference to `User.id` without a database foreign key |
| `createdAt` | timestamp | Token creation time |
| `expiresAt` | timestamp | Token expiry; 30 days from creation |
| `familyExpiresAt` | timestamp | Absolute family expiry; 30 days from login |
| `usedAt` | timestamp or `null` | Set once on successful rotation |
| `revoked` | boolean | Marks revoked tokens; any revoked row revokes the family |
| `claims` | JSON object or `null` | Stored token claims |

### Token responses

```json
{
  "accessToken": "eyJhbGciOi...",
  "refreshToken": "opaque-refresh-token",
  "expiresIn": 900
}
```

`LoginResponse` is `TokenPair` plus `user: PublicUser`:

```json
{
  "accessToken": "eyJhbGciOi...",
  "refreshToken": "opaque-refresh-token",
  "expiresIn": 900,
  "user": {
    "id": 1,
    "email": "user@gmail.com",
    "nickname": "user",
    "role": "USER",
    "avatarUrl": "/users/1/avatar?v=1767225600000"
  }
}
```

## Acceptance criteria

- Login for an active account returns tokens, `expiresIn: 900` and `PublicUser` with `nickname` and without password data. Wrong password, unknown email and soft-deleted user return the same `401` body with `invalid_credentials`.
- `GET /api/auth/me` returns the active user, rejects missing or invalid bearer tokens with a Bearer challenge, and reflects role changes and soft deletion immediately.
- Refresh rotates tokens, makes the previous refresh token unusable, revokes the family on reuse and rejects refresh for soft-deleted users.
- Logout revokes only the presented token family and returns `204` for valid, unknown and malformed tokens.
- Invalid requests return `validation_failed` with field details; unexpected failures return a generic `internal_error` without secrets.
- The nickname migration backfills existing user nicknames deterministically and enforces non-null uniqueness.
- `npm run db:seed` creates missing seed accounts with fixed nicknames, skips existing and soft-deleted accounts, and preserves all existing fields on repeated runs. Compose runs the seeder after applying the contract.
- The frontend login page has no header, shows a back-to-landing control and a form temporarily prefilled with the development admin credentials, validates input, shows loading and localized errors, stores the session with nickname and avatar URL and redirects to `/app`. Protected `/app` and project routes redirect unauthenticated visitors to login; user menus expose nickname, email, avatar and sign-out.
- Frontend API calls attach bearer auth, rotate once on `401` with concurrent requests sharing one refresh, retry the original request once and clear the session when refresh is rejected. Sign-out clears the local session even when the server request fails. On client startup with a stored session, the frontend fetches `/api/auth/me` and updates the cached nickname, email, role and avatar URL while keeping tokens intact; legacy stored sessions without `avatarUrl` remain valid.
- Automated backend and frontend tests cover these requirements and pass.
