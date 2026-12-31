# User profile

Status: Implemented

## Problem and goal

Signed-in users need a place to view and update their own account without administrator involvement: display name, sign-in email, password and avatar. The feature provides a profile area under `/app/profile` with the shared `/app` top row, a left section list and a right child page, starting with the user information page.

## Scope

The feature applies to backend `users`, `storage` and `prisma` modules; Prisma `User` avatar fields; frontend route files under `/app/profile`, page slice `profile`, widgets `widgets/app-shell` and `widgets/project-shell`, feature `features/auth`, `shared/session`, `shared/ui` avatar primitives, localized Russian and English strings and the `vue-advanced-cropper` dependency.

Role management, additional profile sections, email verification, avatar removal and public registration are out of scope. Roles are changed directly in the database for now.

## Requirements

- `/app` and profile pages MUST use the shared `/app` top row with the logo linking to `/app`, theme and language switchers, and an avatar dropdown with nickname, email, an active "Profile" item linking to `/app/profile/info` and sign-out. The dropdown MUST NOT contain an inactive "Settings" item.
- Profile pages MUST NOT use the project-shell sidebar. They MUST render the shared top row, a left profile section list and a right content area for the selected section. On narrow screens the section list MUST stack above the content.
- `/app/profile` MUST redirect to `/app/profile/info`. Localized routes MUST exist under `/en/app/profile` and `/en/app/profile/info`.
- Only the "User information" section MUST exist in the profile section list. Future sections MUST live at `/app/profile/<section>`.
- The profile link MUST be available only from the `/app` topbar user menu. The project-shell user menu MUST NOT gain a profile link or a profile item in the project sidebar.
- The profile information page MUST allow editing avatar, nickname and email, MUST display role as read-only, and MUST allow changing password in a separate form.
- Nickname editing MUST NOT require a password.
- Email changes MUST require the current password. The backend MUST verify the current password before accepting an email change.
- Password changes MUST require the new password and its confirmation in the UI and MUST NOT require the old password for an authenticated session.
- Role MUST be displayed with a localized role label and MUST NOT be editable in the UI. The profile update API MUST NOT accept a `role` field.
- Avatar upload MUST accept any browser-decodable image, crop it to a square with `vue-advanced-cropper@2.8.9`, scale the result to at most 512×512 and upload a PNG or JPEG file. The current implementation uploads a square PNG.
- Avatar storage MUST accept JPEG, PNG and WebP files up to 10 MB. Oversized or unsupported uploads MUST return localized errors and MUST NOT change the stored avatar.
- Avatars MUST be displayed in the `/app` topbar, the profile page, the project-shell user menu and `/app` project cards, with initials as fallback. Project card avatars MUST show user nicknames in tooltips on hover; the project workspace specification covers card behavior.
- Successful profile, password and avatar updates MUST update the cached session user so the topbar and profile reflect changes immediately without reloading.
- Existing stored sessions without `avatarUrl` MUST remain accepted and MUST normalize `avatarUrl` to `null`.
- All profile labels, validation messages and error messages MUST be localized in Russian and English. Forms MUST use `zod` schemas with `vee-validate` and `@vee-validate/zod` and shadcn-vue `Form` components.

## User scenarios

### Profile navigation

1. Sign in and open `/app`.
2. Open the avatar menu in the top row and select "Profile". The browser opens `/app/profile/info`.
3. The profile shell shows the shared top row, the profile section list with "User information" active and the profile content on the right.
4. Opening `/app/profile` or `/en/app/profile` redirects to the localized `/app/profile/info` page.
5. Project pages keep their own sidebar without a profile link.

### Update nickname

1. Open `/app/profile/info`.
2. Change the nickname and submit the profile form without entering a password.
3. The backend normalizes, validates and saves the nickname and returns the updated user.
4. The topbar and profile form show the saved nickname.

### Change email

1. Change the email field. The current password field appears.
2. Submit without the current password. The form shows a localized validation error and sends no request.
3. Enter the current password and submit. The backend verifies it and checks email uniqueness.
4. On success the session user and form show the new email and the current password field clears.
5. A wrong current password shows `invalid_current_password` on the current password field; a taken email shows `email_taken` on the email field.

### Change password

1. Fill in the new password and confirmation in the password form.
2. If the values differ, the form shows a localized mismatch error and sends no request.
3. Submit matching values. The backend hashes and saves the new password without requiring the old one.
4. The form clears and shows a success message.

### Change avatar

1. Select an image file in the avatar control.
2. Invalid non-image, empty or larger than 10 MB files show a localized error before opening the cropper.
3. A valid image opens the crop dialog with a square crop area. Adjust the crop and confirm.
4. The frontend encodes the square result as a PNG, uploads it to `PUT /api/users/me/avatar` and updates the session user.
5. The crop dialog closes, the profile avatar and topbar avatar show the new image and a success message appears.
6. An upload error keeps the dialog open with a localized error and the previous avatar remains.

## Business logic

### Profile updates

- `PATCH /api/users/me` requires at least one of `nickname`, `email` or `password`; otherwise it returns `validation_failed`.
- `nickname` is trimmed and lowercased, must be a non-empty string of at most 64 characters and is checked for uniqueness. The check includes soft-deleted users. Uniqueness excludes the current user. Conflicts return `nickname_taken`.
- `email` is trimmed and lowercased, must be a valid email of at most 320 characters and is checked for uniqueness including soft-deleted users, excluding the current user. Conflicts return `email_taken`.
- Email change validation runs before the uniqueness check: when the normalized email differs from the current user's email, `currentPassword` is required and verified against the stored password hash. A missing or wrong password returns `invalid_current_password` on `400`.
- Password change requires a non-empty password of at most 4096 characters and does not verify or require `currentPassword`. The new password is hashed with `PasswordHasher`.
- Only fields whose normalized value differs from the current user are updated. A no-op update returns the current `PublicUser`.
- Role changes are rejected because the DTO uses the global whitelist with `forbidNonWhitelisted`; there is no partial role update behavior.
- Success returns the updated `PublicUser`, including the computed `avatarUrl`, and the frontend updates the session user immediately.

Profile email-change decision:

```mermaid
flowchart TD
    Submit(["Submit profile form"]) --> Normalize["Normalize nickname and email"]
    Normalize --> AtLeast{"nickname, email or password provided?"}
    AtLeast -- No --> ValidationError["400 validation_failed"]
    AtLeast -- Yes --> Nickname{"Nickname changed?"}
    Nickname -- Yes --> NicknameExists{"Nickname used by another row?"}
    NicknameExists -- Yes --> NicknameTaken["409 nickname_taken"]
    NicknameExists -- No --> Email
    Nickname -- No --> Email{"Email changed?"}
    Email -- Yes --> Current{"currentPassword present and valid?"}
    Current -- No --> InvalidPassword["400 invalid_current_password"]
    Current -- Yes --> EmailExists{"Email used by another row?"}
    EmailExists -- Yes --> EmailTaken["409 email_taken"]
    EmailExists -- No --> Save
    Email -- No --> Save["Update changed fields"]
    Save --> Password{"password provided?"}
    Password -- Yes --> Hash["Hash new password"]
    Password -- No --> Result["Return updated PublicUser"]
    Hash --> Result
```

### Avatars

- The frontend file input accepts `image/*` up to 10 MB. Empty or non-image files fail client validation with `invalid_type`; larger files fail with `too_large`.
- The selected image is previewed through an object URL and opened in `vue-advanced-cropper` with a 1:1 stencil and automatic zoom. The dialog waits for the cropper canvas, scales it onto a square canvas of at most 512×512 and encodes `image/png` as `avatar.png`.
- The upload request is `multipart/form-data` with field `avatar`.
- The backend accepts `image/jpeg`, `image/png` and `image/webp` with a non-empty body and size at most `10 * 1024 * 1024` bytes. Other types or empty files return `invalid_avatar_type`; larger files return HTTP `413` with `payload_too_large`. The multipart interceptor enforces the size limit before service validation; the service keeps a defensive check.
- S3 object keys use `avatars/<userId>/<uuid>.<jpg|png|webp>`. Original bytes are stored without server-side transformation.
- Replacement uploads the new object, updates `User.avatarKey` and `User.avatarMime`, then deletes the previous object. If the database update fails after upload, the new object is deleted. Deletion failures are logged and do not fail the request.
- A stored avatar is exposed through `GET /api/users/:id/avatar` to any authenticated user with the stored MIME type, `Content-Length` and `Cache-Control: private, max-age=60`. Missing user avatar metadata or a missing S3 object returns `avatar_not_found` for active users.
- `PublicUser.avatarUrl` is `/users/<id>/avatar?v=<updatedAt timestamp>` when `avatarKey` is set and `null` otherwise. Updating any user field changes `updatedAt` and therefore invalidates the cached URL.
- The frontend fetches avatars as authenticated blobs through the shared API client and renders them through the shared `UserAvatar` component using object URLs, revoking object URLs on change and unmount. A failed or missing avatar falls back to initials.
- The crop dialog cannot be closed while an upload is in progress. Upload errors keep it open for retry or cancellation.

Avatar upload flow:

```mermaid
sequenceDiagram
    actor User
    participant Page as Profile page
    participant API as Backend users
    participant S3 as S3 storage
    participant DB as PostgreSQL

    User->>Page: Select image and confirm square crop
    Page->>Page: Encode 512px square PNG
    Page->>API: PUT /api/users/me/avatar multipart avatar
    API->>API: Validate type and size
    API->>S3: Upload avatars/{userId}/{uuid}.png
    S3-->>API: Upload complete
    API->>DB: Update avatarKey and avatarMime
    alt Database update succeeds
        DB-->>API: Updated user
        API->>S3: Delete previous avatar object
        Note over API,S3: Delete failures are logged and do not fail the request
        API-->>Page: 200 PublicUser with avatarUrl
        Page->>Page: Update session user and object URL
    else Database update fails
        DB-->>API: Error
        API->>S3: Delete uploaded object
        API-->>Page: Error response
        Page->>Page: Show localized error in dialog
    end
```

### Frontend state and errors

- `/app/profile/info` uses `useRequireAuth`; unauthenticated visitors are redirected to the localized login page.
- Nuxt route files under `app/pages/app/profile/` are thin adapters that render the page slice; `/app/profile/index.vue` only performs the localized redirect.
- Update success updates the session through `updateSessionUser`, which replaces the cached user only when ids match and persists `localStorage`.
- Stored sessions are validated on read; `avatarUrl` is optional in stored data and normalized to `null` when absent. New sessions include `avatarUrl` and `/auth/me` sync refreshes it.
- The profile page maps API error codes to field errors or localized alerts: `nickname_taken`, `email_taken`, `invalid_current_password`, `validation_failed`, `network_error` and a generic fallback.
- All new interface text, validation messages and error messages exist in both `ru.json` and `en.json`.

## API contracts

The base path is `/api`. All endpoints require bearer authentication and use the shared error envelope from [Authentication and accounts](../auth/authentication).

| Method | Path | Access | Request | Success |
| --- | --- | --- | --- | --- |
| `PATCH` | `/api/users/me` | Authenticated | JSON with optional `nickname`, `email`, `currentPassword`, `password` | `200` with `PublicUser` |
| `PUT` | `/api/users/me/avatar` | Authenticated | `multipart/form-data` with single `avatar` file | `200` with `PublicUser` |
| `GET` | `/api/users/:id/avatar` | Authenticated | None | `200` with stored image bytes |

### Error responses

| Status | `errorCode` | When |
| --- | --- | --- |
| `400` | `validation_failed` | Profile body fields are invalid, unknown fields such as `role` are sent, no updatable field is provided, or path `:id` is invalid |
| `400` | `invalid_current_password` | Email changes and `currentPassword` is missing or does not match the password hash |
| `400` | `invalid_avatar_type` | Avatar file is empty, missing or not JPEG, PNG or WebP |
| `401` | Shared auth errors | Missing, invalid or expired bearer credentials |
| `404` | `avatar_not_found` | User has no avatar or the stored S3 object is missing |
| `409` | `nickname_taken` | Normalized nickname belongs to another row, including soft-deleted users |
| `409` | `email_taken` | Normalized email belongs to another row, including soft-deleted users |
| `413` | `payload_too_large` | Avatar upload exceeds 10 MB |

## Data formats

### Database model

`User` additions:

| Field | Type | Rules |
| --- | --- | --- |
| `avatarKey` | string or `null` | S3 object key `avatars/<userId>/<uuid>.<ext>` |
| `avatarMime` | string or `null` | Stored avatar MIME type |

### API objects

`PublicUser` in login, `/api/auth/me` and profile responses:

```json
{
  "id": 1,
  "email": "user@gmail.com",
  "nickname": "user",
  "role": "USER",
  "avatarUrl": "/users/1/avatar?v=1767225600000"
}
```

`avatarUrl` is `null` when the user has no avatar. The URL is API-relative and requires bearer authentication.

Profile update body:

```json
{
  "nickname": "new-nickname",
  "email": "new@example.com",
  "currentPassword": "current-secret",
  "password": "new-secret"
}
```

### Request validation

- `nickname`: optional, trimmed and lowercased, non-empty, at most 64 characters.
- `email`: optional, trimmed and lowercased, valid email, at most 320 characters.
- `currentPassword`: optional string, non-empty, at most 4096 characters; required for a changed email.
- `password`: optional string, non-empty, at most 4096 characters; hashed without requiring the old password.
- Unknown fields such as `role` are rejected.
- Avatar: single multipart file field `avatar`, non-empty, MIME JPEG/PNG/WebP and at most 10 MB.

## Acceptance criteria

- `/app` and profile pages use the shared top row; the user menu has an active "Profile" link to `/app/profile/info` and no inactive "Settings" item. Profile pages have no project sidebar, and project-shell menus have no profile link.
- `/app/profile` redirects to `/app/profile/info`; both locales are supported.
- The profile page shows the section list with "User information" active and lets the user edit avatar, nickname, email and password while displaying role as read-only.
- Nickname changes succeed without a password. Email changes require the correct current password and return `invalid_current_password` otherwise. Uniqueness conflicts return `nickname_taken` or `email_taken`, including against soft-deleted rows.
- Password changes succeed with only `password` and no old password; the UI requires confirmation to match.
- Avatar client validation rejects non-images and files over 10 MB, crops to a square, uploads a PNG of at most 512×512 and updates the session user. The backend accepts JPEG, PNG and WebP up to 10 MB, stores `avatars/<userId>/<uuid>.<ext>`, replaces old objects, serves authenticated bytes with private cache headers and returns `avatar_not_found` when missing.
- Avatars render in the `/app` topbar, profile page, project-shell user menu and `/app` project cards, falling back to initials when missing or failed; project card avatars show nickname tooltips on hover. Authenticated blob URLs are revoked when avatars change or components unmount.
- Legacy sessions without `avatarUrl` stay valid and normalize to `null`; profile and avatar updates update the session immediately.
- All profile strings, validation and errors exist in Russian and English. Automated backend and frontend tests cover these requirements and pass.
