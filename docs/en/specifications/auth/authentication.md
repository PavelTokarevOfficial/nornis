# Authentication and accounts

Status: Implemented

## Problem and goal

The application needs authenticated access and a way to identify users before worlds, characters and stories are implemented. The feature provides seed-only accounts, sign-in, token refresh with rotation, sign-out and protection of application routes.

## Scope

The feature applies to backend `auth`, `users` and `prisma` modules, frontend `shared/auth`, `shared/api`, `features/auth` and `/app` pages, the seed command and local Compose startup.

Public registration, password recovery, profile editing, account deletion endpoints and role-specific behavior are out of scope.

## Requirements

- Accounts MUST be created only by the seeder. Public registration and a `register` endpoint or UI MUST NOT exist.
- Every user MUST have a role: `ADMIN` or `USER`. `ADMIN` and `USER` currently have identical access; role-specific rules are deferred.
- The access token MUST be a JWT with a 15-minute lifetime. The login and refresh responses MUST include `expiresIn: 900`.
- The refresh token MUST have a 30-day lifetime and rotate on every successful refresh. Each login starts a token family whose absolute lifetime is 30 days.
- JWT bearer validation MUST load the current active database user on every authenticated request. Role changes and soft deletion MUST take effect without waiting for the access token to expire.
- Soft deletion MUST use the nullable `User.deletedAt` field. Soft-deleted users MUST NOT sign in or pass token validation. This feature MUST NOT expose deletion endpoints or UI.
- Failed sign-in for an unknown email, a wrong password and a soft-deleted user MUST return the same `401` response.
- API errors MUST use one structured response shape and MUST NOT expose secrets, password hashes or internal exception details.
- The seeder MUST create `admin@gmail.com` (`ADMIN`) with password `admin` and `user@gmail.com` (`USER`) with password `user`. The seed credentials MUST be defined in code and MUST NOT be read from environment variables.
- Re-running the seeder MUST NOT modify existing accounts, including soft-deleted accounts; it MUST NOT clear `deletedAt`.
- The `JWT_SECRET` environment variable MUST be at least 32 bytes and is validated at startup.
- The frontend MUST provide localized Russian and English sign-in and sign-out, show loading and error states, protect `/app`, and display the signed-in email and role. Role MUST NOT change available actions yet.
- The login and application pages MUST NOT have a header and MUST provide a back-to-home control; the login form is temporarily prefilled with the development admin credentials `admin@gmail.com` / `admin` during development.
- The frontend session MUST persist in `localStorage` under the `nornis-auth` key. Moving tokens to `httpOnly` cookies is deferred; the XSS risk is accepted for the current stage.
- On `401` from a protected API call, the frontend MUST rotate the refresh token once, retry the original request once and share one refresh request between concurrent calls. If refresh is rejected, the frontend MUST clear the local session.

## User scenarios

### Sign in

1. Open `/app/login` or `/en/app/login`. The page has no header and shows a back-to-home button; the form is temporarily prefilled with `admin@gmail.com` / `admin`.
2. Enter the email and password of a seeded account.
3. Submit the form. The submit button is disabled and shows a loading label while the request is in progress.
4. On success, store the session and navigate to the localized `/app` or `/en/app` page.
5. The application page shows the user email, the localized role and a sign-out button.

### Protected application page

- A visitor with a stored session can open `/app` or `/en/app`.
- A visitor without a session is redirected to `/app/login` or `/en/app/login`.
- An authenticated visitor opening the login page is redirected to `/app` or `/en/app`.

### Session refresh and expiration

- When a protected request returns `401` and a refresh token is available, the API client calls `POST /api/auth/refresh`, saves the rotated token pair and retries the original request once.
- Concurrent `401` responses share one refresh request, because presenting the same refresh token twice is treated as token reuse.
- When refresh is rejected or returns a malformed payload, the local session is cleared.
- When refresh fails because of a network error, the local session is kept for a later attempt.

### Sign out

1. Select the sign-out button on `/app`.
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
- The seeder defines both accounts with fixed credentials in code: `admin@gmail.com` / `admin` with role `ADMIN` and `user@gmail.com` / `user` with role `USER`.
- The first run creates both accounts and logs created emails.
- Subsequent runs skip existing accounts, including soft-deleted ones, and preserve their password, role and `deletedAt`.

## Business logic

- Login normalizes the email by trimming and lowercasing before the lookup. Password verification uses the first-party `@nestjs/authentication` `PasswordHasher`; a password hash requiring rehash is updated after successful verification.
- Successful login issues a JWT access token and a new refresh-token family. Failed login issues no tokens.
- Token claims do not include the user role. Authorization receives the current user loaded from the database.
- Refresh tokens are stored as SHA-256 hashed identifiers, never as raw values. Each record stores its family identifier, user identifier, creation and expiry times, absolute family expiry, optional `usedAt`, `revoked` flag and JSONB claims.
- Refresh rotation atomically marks the presented token as used and creates a replacement in the same family. Presenting a used token revokes the family. Expired-family records are removed during token storage.
- Logout revokes the token family of the presented refresh token and affects no other families of the same user. Logout with an unknown or malformed refresh token succeeds as a `204` no-op.
- Refresh validates that the token owner is still an active user. A soft-deleted user cannot refresh tokens.
- The `UserPolicy.access` authorization policy allows both `ADMIN` and `USER` and denies unauthenticated users. Both roles currently have the same capabilities through this policy.
- The seeder checks each seeded email before creating an account. Accounts and passwords are fixed constants in code; no seed credential environment variables are read. Existing rows are skipped without updating fields or storage of `deletedAt`. Password hashing happens only for accounts that are created.
- On the frontend, the session contains `accessToken`, `refreshToken` and `{ id, email, role }`. Stored session data is validated before use; malformed stored data is removed.
- The frontend API client adds `Authorization: Bearer <accessToken>` when a session exists, serializes JSON bodies, parses structured API errors, returns `undefined` for `204` responses and wraps network failures as `network_error`. It does not automatically retry login or refresh requests.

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
| `passwordHash` | string | Password hash; never returned by the API |
| `role` | enum | `ADMIN` or `USER`, default `USER` |
| `deletedAt` | timestamp or `null` | Soft-deletion marker; `null` means active |
| `createdAt`, `updatedAt` | timestamp | Creation and update times |

`PublicUser` is the API representation:

```json
{
  "id": 1,
  "email": "user@gmail.com",
  "role": "USER"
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
    "role": "USER"
  }
}
```

## Acceptance criteria

- Login for an active account returns tokens, `expiresIn: 900` and `PublicUser` without password data. Wrong password, unknown email and soft-deleted user return the same `401` body with `invalid_credentials`.
- `GET /api/auth/me` returns the active user, rejects missing or invalid bearer tokens with a Bearer challenge, and reflects role changes and soft deletion immediately.
- Refresh rotates tokens, makes the previous refresh token unusable, revokes the family on reuse and rejects refresh for soft-deleted users.
- Logout revokes only the presented token family and returns `204` for valid, unknown and malformed tokens.
- Invalid requests return `validation_failed` with field details; unexpected failures return a generic `internal_error` without secrets.
- `npm run db:seed` creates missing seed accounts, skips existing and soft-deleted accounts, and preserves all existing fields on repeated runs. Compose runs the seeder after applying the contract.
- The frontend login page has no header, shows a back-to-home control and a form temporarily prefilled with the development admin credentials, validates input, shows loading and localized errors, stores the session and redirects to `/app`. Protected `/app` has no header, shows a back-to-home control, redirects unauthenticated visitors to login and displays email, localized role and sign-out for authenticated users.
- Frontend API calls attach bearer auth, rotate once on `401` with concurrent requests sharing one refresh, retry the original request once and clear the session when refresh is rejected. Sign-out clears the local session even when the server request fails.
- Automated backend and frontend tests cover these requirements and pass.
