# Project workspaces

Status: Implemented

## Problem and goal

Nornis needs a workspace container before world content, characters and plots exist. A project is this container: it has a title, description, visibility, address slug, optional cover and member list. The feature provides the `/app` project list, project creation and settings, cover uploads and owner-managed members.

## Scope

The feature applies to backend `projects`, `users` search and `storage`; Prisma models `Project` and `ProjectMember`; frontend Nuxt route files under `/app`, page slices `projects`, `login`, `project-detail`, `project-settings`, `project-members`, entity `entities/project`, shared avatar and tooltip primitives, widgets `widgets/app-shell` and `widgets/project-shell`, features `auth`, `locale-switcher`, `theme-switcher` and localized Russian and English strings.

Project documents are described in [Project documents](../documents/documents). Invite links, self-service membership, server-side image processing and removing a cover without replacing it are also out of scope. The profile area is described in [User profile](../profile/profile).

## Requirements

- Domain terminology MUST use `Project` for the workspace container. Fictional world content is project content and MUST NOT be modeled as a separate top-level `World` entity.
- A project MUST have a unique slug, owner, title, description, visibility, optional cover, timestamps and member list.
- Visibility MUST be `PUBLIC` (default) or `PRIVATE`:
  - `PUBLIC` projects MUST be readable by every authenticated user.
  - `PRIVATE` projects MUST be readable only by the owner and members.
- `/app` MUST require authentication and MUST list accessible projects as cards ordered by `updatedAt` descending.
- Cards MUST show a 16:9 cover with `object-cover` or a placeholder, title, description when present, visibility indicator, and owner and member avatars. Avatars MUST display the user's stored image when available, fall back to initials, and show the user's nickname in a tooltip on hover or keyboard focus; additional hidden members MUST be summarized as `+N` with their nicknames in a tooltip.
- `/app` MUST NOT have a header. Its top row MUST show a logo linking to `/app`, theme and language switches, and an avatar dropdown with the user's avatar, nickname, email, an active "Profile" item linking to `/app/profile/info` and an active "Sign out" item.
- `/app` MUST show loading, empty and error states and MUST NOT show placeholder project cards or placeholder notices.
- Users MUST select an existing project card or create a new project from `/app`. The profile section is described in [User profile](../profile/profile); other `/app` sections are out of scope.
- Project routes MUST be `/app/project/:slug`, `/app/project/:slug/settings`, `/app/project/:slug/members` and `/app/project/:slug/docs/:documentId`, with localized variants under `/en/app`.
- Project pages MUST NOT have a header. They MUST use a compact shadcn-vue sidebar with the logo at the top linking to `/app`, a collapse control and a bottom user menu with the user's avatar, theme and language submenus, owner-only settings and members links, and sign-out. The project sidebar and user menu MUST NOT contain a profile link. In collapsed icon-only mode, the sidebar MUST hide text labels and show only icons and avatars.
- The project detail page MUST render an intentionally empty main workspace.
- The project sidebar MUST display the project document tree described in [Project documents](../documents/documents).
- A non-owner MUST be able to open a public project detail page. Settings and members navigation MUST be hidden, and direct navigation to owner pages MUST redirect to the project detail page.
- Settings and members pages MUST be owner-only on both frontend and backend.
- A private project the user cannot access MUST return `project_not_found`; the frontend MUST show a localized not-found state with a link back to projects.
- Creation MUST validate the required trimmed title of at most 120 characters, optional trimmed description of at most 2000 characters, visibility and optional cover.
- Every project MUST expose three virtual built-in root document sections as described in [Project documents](../documents/documents). Project creation MUST NOT insert section documents; built-in section storage rows are created lazily.
- Project settings MUST allow editing title, description, visibility and slug, and replacing the cover.
- Project and member forms MUST use `zod` schemas with `vee-validate` and `@vee-validate/zod`, integrated with shadcn-vue `Form` components. All labels, validation and server errors MUST be localized in Russian and English.
- The slug MUST be generated from the title on creation and MUST remain unchanged when the title is edited later.
- Manual slug editing MUST be available only in settings and MUST enforce the slug format and uniqueness.
- Cover uploads MUST accept JPEG, PNG and WebP files up to 10 MB. The feature MUST NOT perform server-side resizing, cropping, format conversion, aspect-ratio validation or image dimension validation. The original file MUST be stored in S3 and displayed in a 16:9 frame with `object-cover`.
- Only the owner MUST be able to change settings and manage members. The owner MUST NOT be removable or demotable.
- Members MUST be added by nickname with partial-match suggestions. The members table MUST show nickname, stored `READ` or `EDIT` permission and removal action.
- Member permissions MUST be stored as `READ` or `EDIT`. Document editing MUST enforce them as described in [Project documents](../documents/documents); project settings and membership management remain owner-only.

## User scenarios

### Project list and creation

1. Sign in and open `/app`.
2. The page loads accessible projects and renders project cards or the empty state.
3. Hover or focus a member avatar on a card to see the user's nickname; hover or focus `+N` to see hidden nicknames.
4. Select "Create project".
5. Fill in title, optional description, visibility (default `PUBLIC`) and optional cover.
6. Submit the form. The dialog validates fields, sends `multipart/form-data` with optional `cover`; the created project exposes its three virtual built-in root document sections and the browser navigates to it.
7. On validation or API failure, the dialog shows localized errors and preserves the form.

### Project settings

1. The owner opens the project user menu and selects "Settings".
2. The form loads current title, description, visibility, slug and optional existing cover preview.
3. Change fields and optionally select a new cover.
4. Submit the form. The project is updated and the settings page remains open.
5. If the slug changed, the browser transitions to the localized settings URL of the new slug.

### Members

1. The owner opens "Members" from the project user menu.
2. The panel loads the owner and current members into a table.
3. Type part of a nickname in the add form. After a short debounce, matching active users appear as suggestions without emails.
4. Select a suggestion or enter an exact nickname, choose `READ` or `EDIT` and submit.
5. The new member appears in the table. Change a member's permission with the select or remove the member with the delete action.
6. The owner row has no permission select or remove action.

### Visibility and access

- Any authenticated user can open a public project detail page. A non-owner sees the project shell without settings or members navigation.
- A non-member opening a private project receives a not-found state.
- A non-owner opening settings or members directly is redirected to the project detail page. Direct backend calls return `owner_only` for accessible projects and `project_not_found` for inaccessible private projects.

### Rejected operations

- Unknown project slug or inaccessible private project: `project_not_found`.
- Missing cover: `cover_not_found`.
- Title, description, slug or visibility validation failure: `validation_failed`.
- Invalid manual slug format: `validation_failed`; duplicate manual slug: `slug_taken`.
- Unsupported cover type or empty file: `invalid_cover_type`; file larger than 10 MB: HTTP `413` with `payload_too_large`.
- Adding unknown user: `user_not_found`; adding owner: `owner_cannot_be_member`; adding existing member: `member_exists`.
- Modifying or removing owner: `owner_cannot_be_modified`; unknown member: `member_not_found`.

## Business logic

### Slug generation and validation

- Generation transliterates Cyrillic to Latin (for example `ё → e`, `ж → zh`, `й → y`, `х → kh`, `ц → ts`, `ч → ch`, `ш → sh`, `щ → shch`, `ъ` and `ь` are dropped, `ы → y`, `э → e`, `ю → yu`, `я → ya`), lowercases, applies NFKD compatibility normalization and removes combining marks.
- Every sequence outside `[a-z0-9]` becomes `-`; repeated hyphens collapse; leading and trailing hyphens are removed; the result is limited to 64 characters and trailing hyphens are removed after truncation.
- An empty result falls back to `project`.
- If the slug exists, numeric suffixes `-1`, `-2`, `-3`, ... are appended in order while preserving the 64-character limit.
- Manual slugs MUST match `^[a-z0-9]+(?:-[a-z0-9]+)*$` and be at most 64 characters. Uppercase letters, spaces, repeated hyphens and leading or trailing hyphens are invalid.
- Title edits do not regenerate the slug. Only an explicit `slug` field in a settings update changes it.
- Changing a slug makes the old address unavailable and returns `project_not_found` for the old slug.
- Existing projects are never renamed automatically when a collision suffix is added.

Project creation slug generation:

```mermaid
flowchart TD
    Title["Project title"] --> Transliterate["Transliterate Cyrillic and lowercase"]
    Transliterate --> Normalize["NFKD normalize and strip combining marks"]
    Normalize --> Replace["Replace non a-z0-9 with hyphen"]
    Replace --> Clean["Collapse hyphens, trim and limit to 64 characters"]
    Clean --> Empty{"Empty result?"}
    Empty -- Yes --> Fallback["Use project"]
    Empty -- No --> Candidate["Candidate slug"]
    Fallback --> Candidate
    Candidate --> Exists{"Slug already exists?"}
    Exists -- No --> Save["Use slug"]
    Exists -- Yes --> Suffix["Append -1, -2, ... within 64 characters"]
    Suffix --> Save
```

### Access control

- Project access checks run on the backend for list, detail, cover and membership endpoints.
- Project creation inserts only the project row; the three virtual built-in root document sections (`PROJECT_DESCRIPTION`, `ENVIRONMENT`, `PLOT`) are resolved by the documents module without stored document rows, and their `ProjectSection` rows are created lazily when content or images exist; see [Project documents](../documents/documents).
- The accessible list contains all `PUBLIC` projects plus `PRIVATE` projects where the user is the owner or a member. Projects are ordered by `updatedAt` descending.
- For `PRIVATE` projects without access, all endpoints return `project_not_found` to avoid revealing existence.
- For accessible projects, non-owners can read detail and cover but receive `owner_only` for settings and member management.
- `UserPolicy.access` requires any authenticated `ADMIN` or `USER`; role-specific project rules do not exist yet.
- `READ` and `EDIT` permissions are persisted on `ProjectMember`. They restrict document mutations as described in [Project documents](../documents/documents): the owner and `EDIT` members can edit documents, while `READ` members view them read-only. Settings and membership management remain owner-only.

Project access decision:

```mermaid
flowchart TD
    Request(["Project API request"]) --> Auth{"Bearer token valid?"}
    Auth -- No --> Unauthorized["401 authentication error"]
    Auth -- Yes --> Exists{"Project exists?"}
    Exists -- No --> NotFound["404 project_not_found"]
    Exists -- Yes --> Access{"PUBLIC or owner/member?"}
    Access -- No --> NotFound
    Access -- Yes --> OwnerOnly{"Owner-only operation?"}
    OwnerOnly -- No --> Allowed["Allow read or allowed action"]
    OwnerOnly -- Yes --> Owner{"Requester is owner?"}
    Owner -- Yes --> Allowed
    Owner -- No --> Forbidden["403 owner_only"]
```

### Covers and storage

- Cover files are accepted only with MIME types `image/jpeg`, `image/png` and `image/webp`, with a non-empty body and size at most `10 * 1024 * 1024` bytes.
- S3 object keys use `projects/<uuid>/cover.<jpg|png|webp>`. The original bytes and MIME type are stored without transformation.
- The storage service ensures the configured bucket exists using `HeadBucket` and `CreateBucket` before upload. If the bucket already exists, creation errors of type `BucketAlreadyOwnedByYou` or `BucketAlreadyExists` are ignored.
- A missing S3 object is mapped to `cover_not_found`.
- Cover URLs in API responses are API-relative `/projects/:slug/cover?v=<updatedAt timestamp>`. The frontend fetches the image with bearer authentication as a blob and renders an object URL; it revokes the object URL on change or unmount.
- The cover endpoint returns the stored bytes with the stored MIME type, `Content-Length` and `Cache-Control: private, max-age=60`.
- Replacing a cover uploads the new object, updates the database and deletes the old object. If the database update fails after upload, the new object is deleted. Deletion failures are logged and do not fail the request.
- The multipart file limit enforces the 10 MB limit before service validation; oversized uploads return HTTP `413` with `payload_too_large`. The service keeps a defensive `cover_too_large` check, and the frontend maps both codes to the localized cover size error.
- No server-side resizing, cropping, conversion, dimension check or aspect-ratio check is performed. The client previews and displays covers in a 16:9 frame with `object-cover`; a missing or failed cover shows a placeholder icon.

Cover replacement flow:

```mermaid
sequenceDiagram
    actor Owner
    participant Page as Settings page
    participant API as Backend projects
    participant S3 as S3 storage
    participant DB as PostgreSQL

    Owner->>Page: Submit settings with a new cover
    Page->>API: PATCH /api/projects/:slug multipart
    API->>API: Validate fields and cover type/size
    API->>S3: Upload new object projects/{uuid}/cover.{ext}
    S3-->>API: Upload complete
    API->>DB: Update cover key and MIME type
    alt Database update succeeds
        DB-->>API: Updated project
        API->>S3: Delete previous cover object
        Note over API,S3: Delete failures are logged and do not fail the request
        API-->>Page: 200 ProjectDetail
        Page-->>Owner: Keep settings page open
    else Database update fails
        DB-->>API: Error
        API->>S3: Delete uploaded object
        API-->>Page: Error response
        Page-->>Owner: Show localized error
    end
```

### Members

- Member add normalizes nickname by trimming and lowercasing; the backend searches active users (`deletedAt` is `null`) by exact nickname.
- User search normalizes the query by trimming and lowercasing, matches active users whose nickname contains the term case-insensitively, orders by nickname ascending, returns at most 10 results and exposes only `id` and `nickname`.
- The frontend waits 250 ms after input before searching, ignores stale responses, hides suggestions after selecting a user and does not reopen suggestions for the selected nickname.
- The owner is not stored in `ProjectMember`; the owner is returned separately by the members endpoint.
- New members default to `READ` if permission is omitted.
- Duplicate membership is rejected by the `(projectId, userId)` uniqueness constraint and mapped to `member_exists`.
- Removing a member immediately removes private project access.
- Permission changes and removals update the UI optimistically. Failed permission changes revert to the previous value and show a localized error.

Member search and management flow:

```mermaid
sequenceDiagram
    actor Owner
    participant Page as Members page
    participant API as Backend projects
    participant DB as PostgreSQL

    Owner->>Page: Type part of a nickname
    Page->>API: GET /api/users/search?q=...
    API->>DB: Search active users by nickname
    DB-->>API: Matching users
    API-->>Page: Up to 10 users with id and nickname
    Owner->>Page: Submit nickname and permission
    Page->>API: POST /api/projects/:slug/members
    API->>DB: Insert ProjectMember
    DB-->>API: Created member
    API-->>Page: 201 ProjectMemberSummary
    Owner->>Page: Change permission or remove member
    Page->>API: PATCH or DELETE /api/projects/:slug/members/:userId
    API->>DB: Update or delete ProjectMember
    DB-->>API: Updated row or empty result
    API-->>Page: 200 ProjectMemberSummary or 204
```

### Avatars and tooltips

- Project owner and member objects in list, detail and member responses include `avatarUrl`: `/users/<id>/avatar?v=<updatedAt timestamp>` when the user has an avatar and `null` otherwise.
- `/app` project cards show the owner and members in order without duplicates, up to four visible avatars. Missing or failed avatars fall back to initials.
- Hovering or focusing a visible avatar shows its nickname through the shared `Tooltip` UI component. When members are hidden, the `+N` count shows the hidden nicknames in a tooltip.

### Frontend state and errors

- Protected `/app` routes use `useRequireAuth` and redirect unauthenticated visitors to the localized login page.
- Nuxt route files only import and render page slice components. Page loading, access checks and redirects, SEO metadata, errors and handlers live in page `model` composables; shared project-page loading, owner checks and shell states live in `widgets/project-shell`. Forms and dialogs bind page or feature `model` composables.
- Project responses include computed `isOwner` and `myPermission` for the current user (`null` for the owner and for public non-members).
- Forms validate with Zod schemas and display per-field validation messages through shadcn-vue `Form` components and `vee-validate` `useForm`. Cover format and size are validated client-side before submission; server `slug_taken` is attached to the `slug` field, and other API errors show a localized alert or field message. Oversized cover responses (`payload_too_large` and `cover_too_large`) show the localized cover size error.
- The frontend API client sends bearer authentication, supports JSON and `FormData` bodies, retries `401` once through shared refresh rotation and supports authenticated blob responses for covers and user avatars.
- All new interface text, validation messages and error messages exist in both `ru.json` and `en.json`.

## API contracts

The base path is `/api`. All endpoints require bearer authentication and use the shared error envelope. JSON and `multipart/form-data` bodies are accepted for project creation and update; cover uploads use multipart field `cover`.

| Method | Path | Access | Request | Success |
| --- | --- | --- | --- | --- |
| `GET` | `/api/projects` | Authenticated | None | `200` with `ProjectSummary[]` |
| `POST` | `/api/projects` | Authenticated | `title`, `description?`, `visibility?`, `cover?` | `201` with `ProjectDetail` |
| `GET` | `/api/projects/:slug` | Authenticated with project access | None | `200` with `ProjectDetail` |
| `PATCH` | `/api/projects/:slug` | Owner | Any of `title`, `description`, `visibility`, `slug`, `cover` | `200` with `ProjectDetail` |
| `GET` | `/api/projects/:slug/cover` | Authenticated with project access | None | `200` with image bytes |
| `GET` | `/api/projects/:slug/members` | Owner | None | `200` with `ProjectMembersResponse` |
| `POST` | `/api/projects/:slug/members` | Owner | `{ "nickname": string, "permission"?: "READ" \| "EDIT" }` | `201` with `ProjectMemberSummary` |
| `PATCH` | `/api/projects/:slug/members/:userId` | Owner | `{ "permission": "READ" \| "EDIT" }` | `200` with `ProjectMemberSummary` |
| `DELETE` | `/api/projects/:slug/members/:userId` | Owner | None | `204` with an empty body |
| `GET` | `/api/users/search?q=` | Authenticated | Query `q` optional, at most 64 characters | `200` with `UserSearchResult[]` |

### Error responses

| Status | `errorCode` | When |
| --- | --- | --- |
| `400` | `validation_failed` | Request body, multipart fields or query validation fails, including manual slug format |
| `400` | `invalid_cover_type` | Cover is empty or its MIME type is not JPEG, PNG or WebP |
| `400` | `owner_cannot_be_member` | Owner is added as a member |
| `400` | `owner_cannot_be_modified` | Owner permission is updated or the owner is removed |
| `401` | Shared auth errors | Missing, invalid or expired bearer credentials |
| `403` | `owner_only` | Non-owner tries to update an accessible project or manage its members |
| `404` | `project_not_found` | Project does not exist or is private without access |
| `404` | `cover_not_found` | Accessible project has no cover or its S3 object is missing |
| `404` | `user_not_found` | Added nickname does not match an active user |
| `404` | `member_not_found` | Member does not exist in the project |
| `409` | `slug_taken` | Manual slug already belongs to another project |
| `409` | `member_exists` | User is already a project member |
| `413` | `payload_too_large` | Multipart cover exceeds 10 MB |

## Data formats

### Enums

- `ProjectVisibility`: `PUBLIC` or `PRIVATE`, default `PUBLIC`.
- `ProjectPermission`: `READ` or `EDIT`, default `READ`.

### Database models

`Project`:

| Field | Type | Rules |
| --- | --- | --- |
| `id` | integer | Primary key, auto-incremented |
| `ownerId` | integer | Foreign key to `User.id` |
| `title` | string | Required; API maximum 120 characters |
| `slug` | string | Unique; maximum 64 characters; `^[a-z0-9]+(?:-[a-z0-9]+)*$` |
| `description` | string | Default empty string; API maximum 2000 characters |
| `visibility` | enum | `ProjectVisibility`, default `PUBLIC` |
| `coverImageKey` | string or `null` | S3 object key |
| `coverImageMime` | string or `null` | Stored cover MIME type |
| `createdAt`, `updatedAt` | timestamp | Creation and update times |
| `members` | relation | `ProjectMember[]` |

`ProjectMember`:

| Field | Type | Rules |
| --- | --- | --- |
| `id` | integer | Primary key, auto-incremented |
| `projectId` | integer | Foreign key to `Project.id`, cascade delete |
| `userId` | integer | Foreign key to `User.id`, cascade delete |
| `permission` | enum | `ProjectPermission`, default `READ` |
| `createdAt` | timestamp | Creation time |

`ProjectMember` has a unique constraint on `(projectId, userId)` and indexes on `projectId` and `userId`. `User.nickname` is a unique required string defined in [Authentication and accounts](../auth/authentication).

### API objects

`ProjectSummary`:

```json
{
  "id": 10,
  "slug": "moy-proekt",
  "title": "Мой проект",
  "description": "Описание проекта",
  "visibility": "PUBLIC",
  "owner": { "id": 1, "nickname": "admin", "avatarUrl": "/users/1/avatar?v=1767225600000" },
  "members": [{ "userId": 2, "nickname": "user", "avatarUrl": null, "permission": "READ" }],
  "coverUrl": "/projects/moy-proekt/cover?v=1767225600000",
  "createdAt": "2026-01-01T00:00:00.000Z",
  "updatedAt": "2026-01-01T00:00:00.000Z"
}
```

`ProjectDetail` extends `ProjectSummary` with `isOwner: boolean` and `myPermission: "READ" | "EDIT" | null`. `myPermission` is `null` for the owner and for public non-members.

`ProjectMembersResponse`:

```json
{
  "owner": { "id": 1, "nickname": "admin", "avatarUrl": "/users/1/avatar?v=1767225600000" },
  "members": [{ "userId": 2, "nickname": "user", "avatarUrl": null, "permission": "READ" }]
}
```

`ProjectMemberSummary` contains `userId`, `nickname`, `avatarUrl` and `permission`; `ProjectMemberUser` contains `id`, `nickname` and `avatarUrl`. `avatarUrl` is `null` when the user has no avatar and requires bearer authentication when requested. For `PATCH` and `DELETE` member endpoints, `:userId` is parsed as an integer path parameter.

`UserSearchResult` contains `id` and `nickname` and never includes email or other account fields.

### Request validation

- Create project: `title` is required, trimmed, non-empty and at most 120 characters; `description` is optional, trimmed and at most 2000 characters; `visibility` is optional `PUBLIC` or `PRIVATE`; `cover` is optional multipart file.
- Update project: all create fields are optional; `slug` is optional, trimmed, at most 64 characters and must match `^[a-z0-9]+(?:-[a-z0-9]+)*$`. Unknown fields are rejected.
- Add member: `nickname` is required, trimmed, lowercased, non-empty and at most 64 characters; `permission` is optional `READ` or `EDIT`, default `READ`.
- Update member: `permission` is required `READ` or `EDIT`.
- User search: `q` is optional, trimmed, lowercased and at most 64 characters. A missing or empty query returns an empty array.

## Acceptance criteria

- `GET /api/projects` returns only accessible projects ordered by update time, including `avatarUrl` for the owner and members. Creation generates transliterated unique slugs with `-1`, `-2`, `-3` collision suffixes and supports optional covers.
- Title updates preserve the slug. Manual slug updates validate format and uniqueness, return `validation_failed` or `slug_taken` on failure and make the old slug return `project_not_found`.
- Public projects are readable by any authenticated user; private projects are visible only to the owner and members. Non-owners cannot update settings or manage members.
- Cover upload accepts JPEG, PNG and WebP up to 10 MB, rejects other types and oversized files, stores original bytes in S3, serves them only to users with project access, replaces old objects and returns `cover_not_found` when missing.
- Owners can search active users by nickname, add members with `READ` or `EDIT`, update permissions and remove members. Adding the owner, adding duplicates, modifying the owner and removing the owner return the specified errors.
- `/app` shows project cards with covers, metadata and owner/member avatars using stored user images with initials fallback and nickname tooltips, loading, empty and error states, and a top row with logo, theme and language switches and an avatar dropdown with an active profile link and no inactive settings item. Creating a project opens its detail route.
- Project detail uses the no-header sidebar shell with an empty main workspace and the project document tree. The sidebar collapses to icon-only mode with text hidden and expands back. The user menu shows the user's avatar and has no profile link. Owner sees settings and members links; non-owners do not. Settings and members pages redirect non-owners and show localized validation and server errors.
- All new UI strings and errors exist in Russian and English. Automated backend and frontend tests cover these requirements and pass.
