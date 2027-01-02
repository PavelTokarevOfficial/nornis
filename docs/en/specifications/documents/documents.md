# Project documents

Status: Implemented

## Problem and goal

A project needs structured Markdown content for world sections, characters, places, planets, races, factions, items, events, stories and timelines. The feature provides a project document tree in the project sidebar, a document page with a Markdown block editor, document properties with type hierarchy and plot date ranges, chronological navigation and project-scoped image uploads. Images are stored in S3 and served through access-controlled API URLs.

## Scope

The feature applies to backend `documents` and `projects` modules, which use `storage` and `prisma`; Prisma enums `DocumentType` and `DocumentSystemKey` and models `Document` and `DocumentImage`; frontend route `/app/project/:slug/docs/:documentId`, page slice `document`, entity `entities/document`, and document tree in `widgets/project-shell`; dependency `@milkdown/crepe` with `@milkdown/kit`; localized Russian and English strings.

Wiki-links, backlink graph, MCP integration, revision history and separate folders are out of scope. The workspace AI assistant is described in [AI workspace chats](../ai/ai-chats). Document types restrict nesting through the project hierarchy, `SECTION` is reserved for built-in root sections, and `RULE` is removed. `STORY` and `EVENT` documents carry mandatory date ranges and are ordered chronologically inside the Plot subtree. Every project has three built-in root sections that organize its documents. External image URLs are not uploaded by Nornis.

## Requirements

- A `Document` MUST belong to a project and have an id, nullable `parentId`, `position` among siblings, type, nullable `systemKey`, optional icon, title, Markdown `content`, nullable date-only `startDate` and `endDate`, `createdAt` and `updatedAt`.
- A document MUST have one of eleven types. Each type MUST have a localized label and a default emoji icon. A custom non-empty `icon` overrides the default icon. `RULE` MUST NOT exist as a document type.
- Each project MUST have exactly three built-in root sections identified by `systemKey`:

| `systemKey` | Russian title | English title | Position |
| --- | --- | --- | --- |
| `PROJECT_DESCRIPTION` | Описание проекта | Project description | `0` |
| `ENVIRONMENT` | Окружение | Environment | `1` |
| `PLOT` | Сюжет | Plot | `2` |

- Built-in sections MUST be `SECTION` documents with `parentId = null` and `type = 'SECTION'`. They MUST be created atomically when the project is created. The migration for existing projects MUST reuse matching root sections when available and MUST insert any missing sections. `systemKey` MUST be unique within a project.
- Built-in section titles MUST be localized in the UI from `systemKey`; stored titles provide the default Russian labels. Built-in sections MUST NOT be renamed, moved, type-changed, icon-changed, date-changed or deleted. Their Markdown content MUST remain editable by users with edit access.
- The document API MUST NOT allow creating root documents. Every new document MUST be created inside an existing document or built-in section by passing `parentId`.

| Type | Russian label | English label | Default icon |
| --- | --- | --- | --- |
| `NOTE` | Заметка | Note | 📝 |
| `SECTION` | Раздел | Section | 📁 |
| `CHARACTER` | Персонаж | Character | 🧑 |
| `LOCATION` | Место | Location | 🗺️ |
| `PLANET` | Планета | Planet | 🪐 |
| `RACE` | Раса | Race | 🛸 |
| `FACTION` | Фракция | Faction | ⚔️ |
| `ITEM` | Предмет | Item | 🗡️ |
| `EVENT` | Событие | Event | ⚡ |
| `STORY` | История | Story | 📖 |
| `TIMELINE` | Таймлайн | Timeline | 🕰️ |

- `SECTION` MUST be reserved for built-in root sections. It MUST NOT be offered in the create dialog or in the document type selector, and the API MUST reject creating or changing a document to `SECTION` with `document_type_not_allowed`.
- `NOTE` MAY be created wherever its parent allows it, including built-in sections, and MUST be a leaf that cannot contain child documents.
- Type hierarchy MUST be enforced for creation and type changes:
  - `PROJECT_DESCRIPTION` MAY contain only `NOTE`.
  - `ENVIRONMENT` MAY contain `TIMELINE` and `NOTE`.
  - `PLOT` MAY contain `STORY`, `EVENT` and `NOTE`.
  - `STORY` MAY contain `EVENT` and `NOTE`; `EVENT` MAY contain only `NOTE`; `STORY` and `EVENT` MUST be allowed only inside the `PLOT` subtree.
  - World hierarchy under `ENVIRONMENT` and `TIMELINE`: `TIMELINE` has level 1; `PLANET`, `LOCATION`, `RACE` and `FACTION` have level 2; `CHARACTER` and `ITEM` have level 3; `NOTE` is a universal leaf. A child type MUST have a strictly lower level than its parent, so `TIMELINE → CHARACTER` and `PLANET → CHARACTER` are allowed while `CHARACTER → PLANET` is forbidden; nested `TIMELINE` is forbidden.
- Type changes MUST be validated against the current parent context and existing children. An incompatible type change MUST fail with `document_type_not_allowed` and leave the document unchanged.
- `STORY` and `EVENT` MUST have mandatory `startDate` and `endDate` values in `YYYY-MM-DD` format, MUST be valid calendar dates and MUST satisfy `endDate >= startDate`. Every other type MUST NOT have dates. Changing a dated document to another type MUST clear its dates; changing another type to `STORY` or `EVENT` MUST require both dates in the same request or subsequent valid state transition. The properties UI MUST show date fields only for `STORY` and `EVENT`.
- A `STORY` or `EVENT` page MUST display its date range and previous/next navigation buttons at the bottom. Navigation MUST walk all `STORY` and `EVENT` documents in the `PLOT` subtree ordered by `startDate` ascending with `id` tie-break; unavailable directions MUST be disabled.
- The project sidebar MUST show the project document tree on project pages, including the loading, empty, error, retry and active-document states. The active document MUST be highlighted and its ancestor nodes MUST expand automatically.
- The expand/collapse chevron MUST be placed to the right of the document title for all nodes. Built-in system sections MUST hide their icons in the sidebar tree only; their icons MUST remain visible on the document page.
- Document tree nodes MUST be ordered by `position` ascending, then by `id` ascending, except that siblings inside the `PLOT` subtree MUST be ordered chronologically: dated `STORY` and `EVENT` siblings first by `startDate` ascending with `id` tie-break, followed by `NOTE` siblings by `position` ascending then `id` ascending. Expand and collapse controls MUST be shown for nodes with children.
- The sidebar MUST NOT offer creating root documents. For users with edit access, every node that permits at least one child type MUST offer creating a child document; non-system documents MUST also offer rename and delete, while built-in sections MUST NOT offer rename or delete. Users without edit access MUST NOT see these actions.
- Users with edit access MUST be able to move non-system documents by drag-and-drop in the sidebar. Dropping a document onto a valid target document MUST move it inside that target as the last child; dropping before or after a sibling MUST place it at that position under the same parent. Built-in sections MUST NOT be draggable, but MAY accept drops of allowed child types. Users without edit access MUST NOT be able to drag documents or see drop indicators.
- A drag-and-drop move MUST preserve the document type, dates and subtree and MUST be validated against the allowed child hierarchy, self and descendant targets, missing parents and built-in section protection. In the `PLOT` subtree dated `STORY` and `EVENT` documents remain chronologically ordered, so position-based before/after reordering MUST NOT be offered for dated siblings there; active drop targets MUST show before, after or inside feedback and invalid targets MUST NOT accept a drop.
- A successful move MUST replace cached document summaries with normalized sibling positions and update the tree. A failed move MUST show a localized error and keep the tree unchanged.
- Creating a document MUST require a valid parent, accept a title, a type chosen only from the types allowed for that parent, optional icon and, for `STORY` and `EVENT`, mandatory `startDate` and `endDate`, append the document after the last sibling (`max position + 1`, starting at `0`), expand the parent when applicable and navigate to the new document. Creating inside a built-in section MUST be allowed where the hierarchy permits the selected type.
- Deleting a document MUST require explicit confirmation and MUST NOT be allowed for built-in sections. Deleting a user document MUST remove the document, all descendant documents and their images, and MUST navigate to the project page when the deleted subtree contains the active document. Failures MUST show a localized error and keep the tree unchanged.
- Document routes MUST be `/app/project/:slug/docs/:documentId` with localized variants under `/en/app`. Project pages MUST keep the no-header project sidebar with the document tree.
- Switching between documents in the same project MUST keep the project shell, sidebar state and document page component mounted. Only the active document content and editor instance MAY be replaced; the whole page and project sidebar MUST NOT remount or show a full-page loading flash.
- The document page MUST show the document icon, localized title, localized type badge, the date range for `STORY` and `EVENT`, read-only badge when the user cannot edit, save status when the user can edit, and a document properties action for non-system documents when the user has edit access.
- The document page MUST show loading, not-found and error states. Missing or inaccessible projects and documents MUST show the localized not-found state with a link back to the project; invalid document ids MUST be treated as not found. Load failures MUST offer retry.
- Document properties MUST allow editing the title, type, icon and, for `STORY` and `EVENT`, mandatory date range for non-system documents; the type selector MUST offer only types valid for the parent context and existing children; built-in sections MUST NOT show the properties action. Create, rename and properties forms MUST validate with `zod` schemas, use shadcn-vue form components and show localized validation and API errors.
- Read access MUST be granted to every user who can access the project. Create, update, move, delete and image upload MUST be allowed only to the project owner and members with `EDIT` permission. `READ` members and public non-member users MUST see documents in read-only mode with no edit actions, no dragging, no autosave and no mutation requests.
- The Markdown editor MUST use Milkdown/Crepe, loaded lazily with its common, light and dark styles when the document page mounts. The editor MUST use Markdown as the canonical content format and MUST preserve the loaded Markdown while content is unchanged.
- The editor MUST follow the application light/dark theme, locale and read-only state. Localized Crepe labels MUST exist in Russian and English. Editor feature toggles `TopBar`, `AI`, `Mdx` and `Mermaid` MUST be disabled; image blocks MUST be non-resizable with a maximum display width of 720 and maximum display height of 540.
- Content edits MUST autosave after a 1000 ms debounce using `PATCH`. The save status MUST show "Saving… / Сохранение…", "Saved / Сохранено" and an error state with retry. `Cmd/Ctrl+S` MUST prevent the browser save dialog and save immediately. Pending edits MUST be flushed when navigating between documents and best-effort on page unmount.
- Image insertion in the editor MUST support the image block upload control, paste and drag-and-drop. Uploads MUST be validated client-side and server-side.
- Image uploads MUST accept PNG, JPEG, WebP and GIF files up to 5 MB (`5 * 1024 * 1024` bytes). SVG and other types MUST be rejected. Empty files MUST be rejected.
- Uploaded image bytes MUST be stored in S3 under `projects/<projectId>/documents/<uuid>.<jpg|png|webp|gif>` with metadata in `DocumentImage`. Markdown MUST reference the stable URL `/api/document-images/<imageId>`, which MUST remain valid when the project slug changes.
- The frontend MUST resolve authenticated `/api/document-images/<imageId>` URLs into blob object URLs, cache and deduplicate requests, leave external URLs unchanged and revoke created object URLs on unmount.
- Image upload errors MUST be localized: unsupported type, file larger than 5 MB (including multipart `payload_too_large`), network failure, forbidden edit and generic upload failure.

## User scenarios

### Create and edit a document

1. Open a project where the user is the owner or an `EDIT` member. The sidebar shows the three built-in root sections.
2. Open the actions of a built-in section and select "Create subdocument". Choose one of the types allowed for that section, enter a title and, for a story or event, a valid date range, then save. The document is created inside that section.
3. The browser opens the new document page. Type Markdown content in the editor.
4. The status changes to "Saving…" and, after the debounce, the content is saved and the status becomes "Saved".
5. Press `Cmd/Ctrl+S` to save immediately.
6. Open document properties and change title, type, icon or the date range of a story/event. The page header and sidebar update; a type incompatible with the parent or existing children shows a localized error and is not saved.
7. Rename a non-system document from the sidebar. The tree updates.
8. Delete a non-system document from the sidebar, confirm, and observe the subtree removal. If the active document was inside the subtree, the browser returns to the project page.
9. Switch to another document link in the sidebar. The project sidebar and page shell stay mounted while the editor shows the selected document.
10. Open a `STORY` or `EVENT` in the Plot subtree and use the bottom previous/next buttons to move through all stories and events chronologically; at the first and last document the corresponding button is disabled.

### Move and reorder documents

1. As the owner or an `EDIT` member, drag a non-system document by its sidebar row. The drag source is dimmed and valid drop targets show an inside highlight or a before/after line.
2. Drop the document before or after a sibling to reorder it under the same parent, or drop it onto a valid parent document to move it inside as the last child. The client sends `PATCH /api/projects/:slug/documents/:documentId/move` and replaces the tree with the normalized summaries returned by the server.
3. Built-in sections cannot be dragged; dragging them is disabled. They remain valid drop targets for allowed child types.
4. In the Plot subtree, notes can be reordered within their parent, while dated stories and events stay in chronological order and do not offer before/after position drops. A dated document can still be dropped inside a valid parent.
5. Dropping onto an invalid target, into the dragged document itself or into its subtree is ignored. If the server rejects a move, the sidebar shows a localized error and keeps the previous tree.

### Insert an image

1. In an editable document, insert an image from the editor image block, paste it or drop it into the editor.
2. The client validates type and size, uploads multipart `file` and `documentId` to `POST /api/projects/:slug/document-images` and receives `{ id, url, ... }`.
3. The editor inserts standard Markdown `![alt](/api/document-images/<id>)`.
4. The editor resolves the URL through the authenticated image proxy and displays the image.
5. If validation or upload fails, the editor keeps the document usable and the page shows the localized error.

### Read-only access

1. Sign in as a `READ` member of a private project or any authenticated user opening a public project.
2. The sidebar shows the document tree without create, rename or delete actions; document rows are not draggable and do not accept drops.
3. Opening a document shows the content with a read-only badge; editing is disabled and no save or move requests are sent.

### Errors and edge cases

- Unknown project slug or inaccessible private project: `project_not_found`.
- Unknown document id or document from another project: `document_not_found`.
- Creating a document without `parentId`: `document_parent_required`.
- Missing parent document or move target parent, including a parent from another project: `document_parent_not_found`.
- Moving a document into itself or one of its descendants: `document_move_invalid`.
- Accessible project without edit rights on a mutation, including moving a document: `edit_forbidden`.
- Type not allowed in the parent context, during a move, on `SECTION` creation/change, or on a type change incompatible with existing children: `document_type_not_allowed`.
- Missing, malformed or inverted dates, dates on a type other than `STORY`/`EVENT`, or a type change to `STORY`/`EVENT` without dates: `document_dates_invalid` (invalid `YYYY-MM-DD` request syntax may also fail body validation with `validation_failed`).
- Renaming, moving, type-changing, icon-changing or date-changing, or deleting a built-in section: `document_system_protected`.
- Missing image row, missing S3 object or image from an inaccessible project: `document_image_not_found`.
- Unsupported or empty image: `invalid_document_image_type`.
- Image larger than 5 MB: `document_image_too_large` or multipart limit error `payload_too_large`; both return HTTP `413`.

## Business logic

### Built-in sections, tree, ordering, moving and deletion

- Documents are stored as an adjacency list using `parentId`; there is no separate folder table.
- Root documents have `parentId = null` and are reserved for the three built-in sections. The API MUST reject creating documents without `parentId` with `document_parent_required`.
- Project creation creates the project and its three built-in sections in one database transaction. The sections have fixed `systemKey` values, `type = SECTION`, `parentId = null` and positions `0`, `1` and `2`.
- A migration for existing projects assigns each matching existing root section a `systemKey` and inserts missing built-in sections. The unique constraint on `(projectId, systemKey)` guarantees at most one section per key.
- A new document receives `position` equal to the maximum sibling position plus one, or `0` when no siblings exist. It MUST be created with a valid `parentId`; missing `parentId` returns `document_parent_required`, and a parent that does not exist in the project returns `document_parent_not_found`.
- Built-in sections reject title, type, icon and date updates and deletion with `document_system_protected`. Content-only updates remain allowed for edit users. `systemKey` is server-managed and not accepted in API request bodies.
- Sibling order is deterministic: `position` ascending, then `id` ascending. Inside the `PLOT` subtree, dated `STORY`/`EVENT` siblings are ordered by `startDate` ascending with `id` tie-break, followed by `NOTE` siblings using `position` then `id`. The client builds the tree from the flat list and sorts sibling lists with the same rule. A document whose parent is not present in the list is shown as a root.
- Moving a document updates its `parentId` and `position` in one database transaction. The backend removes the document from its old sibling order, clamps the requested `position` to `0..targetSiblingCount`, inserts it into the target sibling list, and rewrites the old and target sibling positions as contiguous `0..n-1` values ordered by `position` then `id`. The move endpoint returns the full updated `DocumentSummary[]` so the client can replace cached summaries in one step.
- Moves reject built-in sections with `document_system_protected`, missing or foreign target parents with `document_parent_not_found`, self or descendant targets with `document_move_invalid`, and type-incompatible target parents with `document_type_not_allowed`. The document type, dates and descendants remain unchanged. In the `PLOT` subtree `position` does not override chronological ordering of dated `STORY`/`EVENT` documents, so the sidebar does not offer before/after drops for dated siblings.
- The sidebar drag controller only allows edit users to drag non-system documents and computes valid drop zones: before/after a sibling when the target parent accepts the dragged type and the siblings are not chronologically ordered in `PLOT`, or inside a target when `allowedChildTypes(target)` contains the dragged type and the target is not the dragged document or its descendant. Drop feedback marks the source as dimmed, highlights a valid inside target or draws a before/after line, and failed moves display a localized error without changing the tree.
- Deleting a non-system document removes the entire subtree through database cascade deletes (`Document.parent` and `DocumentImage.document`). Before deleting, the backend collects storage keys of all images in the subtree, deletes the document and then deletes each S3 object; S3 deletion failures are logged and do not fail the request.
- Document tree state is cached in the `document-tree` Pinia store per project slug. Creating, updating, moving and deleting documents update cached summaries immediately on success; a move replaces the full cached list with the normalized response. The sidebar renders localized titles for built-in sections from `systemKey`.

Project creation provisioning and existing-project backfill:

```mermaid
flowchart TD
    Create["Create project"] --> Tx["Start database transaction"]
    Tx --> Project["Insert Project"]
    Project --> Sections["Insert three SECTION roots: PROJECT_DESCRIPTION, ENVIRONMENT, PLOT"]
    Sections --> Commit["Commit project with sections"]
    Migrate["Migration for existing projects"] --> Match["Match existing root sections by default title"]
    Match --> Assign["Assign systemKey and fixed positions"]
    Assign --> Missing["Insert missing built-in sections"]
    Missing --> Constraint["Enforce unique (projectId, systemKey)"]
```

Document tree access, mutation and system-section flow:

```mermaid
flowchart TD
    Request(["Document API request"]) --> Auth{"Bearer token valid?"}
    Auth -- No --> Unauthorized["401 authentication error"]
    Auth -- Yes --> Project{"Project exists and accessible?"}
    Project -- No --> ProjectNotFound["404 project_not_found"]
    Project -- Yes --> Action{"Read or mutation?"}
    Action -- Read --> AllowedRead["Allow list and detail"]
    Action -- Mutation --> Edit{"Owner or member with EDIT?"}
    Edit -- No --> Forbidden["403 edit_forbidden"]
    Edit -- Yes --> Target{"Operation target"}
    Target -- Create --> Parent{"parentId present and found?"}
    Parent -- No --> ParentError["400 document_parent_required or 404 document_parent_not_found"]
    Parent -- Yes --> Hierarchy{"Type and dates valid for parent?"}
    Hierarchy -- No --> HierarchyError["400 document_type_not_allowed or document_dates_invalid"]
    Hierarchy -- Yes --> AllowedEdit["Allow create, content or move update, delete and image upload"]
    Target -- Content update --> AllowedEdit
    Target -- Move --> MoveSystem{"Built-in section?"}
    MoveSystem -- Yes --> Protected
    MoveSystem -- No --> MoveParent{"Target parent found?"}
    MoveParent -- No --> ParentError
    MoveParent -- Yes --> MoveCycle{"Move into self or descendant?"}
    MoveCycle -- Yes --> MoveError["400 document_move_invalid"]
    MoveCycle -- No --> MoveType{"Type allowed in target parent?"}
    MoveType -- No --> HierarchyError
    MoveType -- Yes --> AllowedEdit
    Target -- Metadata update or delete --> System{"Built-in section?"}
    System -- Yes --> Protected["403 document_system_protected"]
    System -- No --> Metadata{"Type change valid for parent and children?"}
    Metadata -- No --> HierarchyError
    Metadata -- Yes --> AllowedEdit
```

### Type hierarchy, dates and chronological navigation

- The backend owns the authoritative hierarchy rules in `document-hierarchy.ts`; the frontend mirrors the same allowed-child logic to filter create and type-change options. The backend MUST validate every create and type change and is the final authority.
- A parent context is its type plus optional built-in `systemKey`. Built-in roots use `systemKey` rules; `STORY`, `EVENT`, `NOTE`, `TIMELINE` and world types use type rules. `SECTION` is never a valid child.
- On a type change the backend checks the requested type against the parent context and verifies every direct child type remains allowed for the new type. Incompatible changes fail with `document_type_not_allowed`; unchanged or content-only updates are unaffected.
- `STORY` and `EVENT` require valid `YYYY-MM-DD` calendar dates with `endDate >= startDate`. Missing or invalid calendar values return `document_dates_invalid`; malformed body syntax may fail with `validation_failed`. Non-dated types reject any provided date field and clear stored dates when changed away from a dated type.
- The document list includes `startDate` and `endDate`. Chronological previous/next navigation considers all `STORY` and `EVENT` documents in the `PLOT` subtree sorted by `startDate` then `id`, independent of tree depth; the first item disables Previous and the last disables Next.

Type hierarchy and date validation flow:

```mermaid
flowchart TD
    Input["Create or update document"] --> Parent{"Parent context allows type?"}
    Parent -- No --> TypeError["400 document_type_not_allowed"]
    Parent -- Yes --> Children{"Type change: all children allowed?"}
    Children -- No --> TypeError
    Children -- Yes --> Dated{"STORY or EVENT?"}
    Dated -- Yes --> Dates{"Both dates present, valid calendar and end >= start?"}
    Dates -- No --> DateError["400 document_dates_invalid"]
    Dates -- Yes --> Save["Save document and dates"]
    Dated -- No --> NoDates{"Date fields provided?"}
    NoDates -- Yes --> DateError
    NoDates -- No --> Clear["Save with null dates"]
```

### Access control

- Project access is resolved through `ProjectsRepository` and the project access rules in [Project workspaces](../projects/project-workspaces).
- `PUBLIC` projects are readable by every authenticated user; `PRIVATE` projects are readable only by the owner and members.
- `canEdit` is true for the owner and for members whose stored permission is `EDIT`. It is false for `READ` members and public non-members.
- `listDocuments`, `getDocument` and `getImage` require project read access. `createDocument`, `updateDocument`, `moveDocument`, `deleteDocument` and `uploadImage` require edit access.
- Image serving resolves the owning project from the image row and checks project read access. Missing images and inaccessible projects both return `document_image_not_found` to avoid revealing existence.
- Document metadata and content from another project are not reachable through a project-scoped document route.

### Saving and editor lifecycle

- The page holds `draftContent` and `savedContent`. An editor update marks the state as "Saving…" and schedules a debounce of 1000 ms. If content returns to the saved value, the timer is cleared and the status becomes "Saved".
- A save request sends only `{ content }` to `PATCH /api/projects/:slug/documents/:documentId`. Only one save request is in flight at a time. After a successful save the cached document is updated; if the draft still differs, another save runs when forced or on the next debounce.
- `Cmd/Ctrl+S` triggers an immediate save loop that keeps flushing until the draft matches the saved content. On failure the status shows an error with a retry action.
- Changing project slug or document id flushes pending content for the previous document before loading the next one. Unmounting flushes pending content and increments the document generation so late responses do not mutate state.
- The document route key depends on the route and project slug, not on `documentId`. Switching between documents in the same project therefore keeps the document page and `ProjectShell` mounted; only the page content, document data and editor instance change, avoiding a full-page loading flash and preserving sidebar state.
- The editor is keyed by document id, so switching documents creates a fresh Crepe instance. Crepe is destroyed on unmount. `setReadonly`, `setTheme` and `setLocale` update an existing instance in place.
- When the user cannot edit, content changes are ignored, keyboard save does nothing and the editor stays read-only.

Editor and autosave state flow:

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Saving: content changed
    Saving --> Saved: save succeeds and draft matches
    Saving --> Saving: content changed again
    Saving --> Error: PATCH fails
    Error --> Saving: retry or Cmd/Ctrl+S
    Saved --> Saving: content changed or Cmd/Ctrl+S
    Saving --> Idle: document switched or unmounted after flush
```

### Images

- Upload accepts one multipart file in field `file` and field `documentId`. The document MUST exist in the project and the requester MUST have edit access.
- Client validation rejects empty files, files outside `image/png`, `image/jpeg`, `image/webp`, `image/gif` and files larger than `5 * 1024 * 1024` bytes before upload.
- `FileInterceptor` enforces the 5 MB limit for the single `file` field before controller logic; oversized multipart uploads return HTTP `413` with `payload_too_large`. The service also validates size defensively and returns `413` `document_image_too_large`.
- The storage object key is `projects/<projectId>/documents/<uuid>.<ext>` where extension is `png`, `jpg`, `webp` or `gif` from the MIME type. Original bytes and MIME type are stored without transformation.
- After a successful S3 upload the backend inserts `DocumentImage` with `projectId`, `documentId`, `storageKey`, `mimeType` and `size`. If the database insert fails, the uploaded S3 object is deleted quietly and the error is returned.
- The upload response returns `id`, `url` (`/api/document-images/<id>`), `mimeType`, `size` and `createdAt`. The URL depends only on the image id and stays valid across project slug changes.
- Serving is authenticated through `GET /api/document-images/:imageId`. The response sets the stored `Content-Type`, `Content-Length` and `Cache-Control: private, max-age=60`.
- The frontend image proxy matches only `/api/document-images/<digits>` and fetches it through `ApiClient.requestBlob` with bearer authentication. It returns an object URL per source URL, deduplicates concurrent requests and revokes all object URLs on unmount. Unmatched URLs are returned unchanged.

Document image upload and display flow:

```mermaid
sequenceDiagram
    actor Editor as Author
    participant Page as Document page
    participant API as Backend documents
    participant S3 as S3 storage
    participant DB as PostgreSQL

    Editor->>Page: Select, paste or drop an image
    Page->>Page: Validate MIME and 5 MB size
    Page->>API: POST /api/projects/:slug/document-images multipart file, documentId
    API->>API: Check project access and EDIT permission
    API->>DB: Verify document belongs to project
    API->>S3: Upload projects/{projectId}/documents/{uuid}.{ext}
    API->>DB: Insert DocumentImage metadata
    alt Database insert succeeds
        DB-->>API: Created image
        API-->>Page: 201 DocumentImageInfo with url /api/document-images/{id}
        Page->>Page: Insert Markdown image with the stable URL
        Page->>API: GET /api/document-images/{id} with bearer token
        API->>DB: Load image and owning project
        API->>API: Check project read access
        API->>S3: Download stored bytes
        S3-->>API: Image bytes
        API-->>Page: 200 image bytes with Cache-Control private
        Page->>Page: Resolve blob object URL and render image
    else Database insert fails
        DB-->>API: Error
        API->>S3: Delete uploaded object
        API-->>Page: Error response
        Page->>Page: Show localized upload error
    end
```

## API contracts

The base path is `/api`. All endpoints require bearer authentication and use the shared error envelope. Document list, detail, create, update, move and delete are scoped by project slug. Path parameters `:documentId` and `:imageId` are integer path parameters.

| Method | Path | Access | Request | Success |
| --- | --- | --- | --- | --- |
| `GET` | `/api/projects/:slug/documents` | Project read | None | `200` with `DocumentSummary[]` |
| `POST` | `/api/projects/:slug/documents` | Project edit | `{ "title": string, "type"?: DocumentType, "icon"?: string \| null, "parentId": integer, "startDate"?: "YYYY-MM-DD", "endDate"?: "YYYY-MM-DD" }` | `201` with `DocumentDetail` |
| `GET` | `/api/projects/:slug/documents/:documentId` | Project read | None | `200` with `DocumentDetail` |
| `PATCH` | `/api/projects/:slug/documents/:documentId` | Project edit | Any of `title`, `content`, `type`, `icon`, `startDate`, `endDate`; metadata and date fields rejected for built-in sections | `200` with `DocumentDetail` |
| `PATCH` | `/api/projects/:slug/documents/:documentId/move` | Project edit | `{ "parentId": integer, "position": integer }` | `200` with normalized `DocumentSummary[]` |
| `DELETE` | `/api/projects/:slug/documents/:documentId` | Project edit | None | `204` with an empty body |
| `POST` | `/api/projects/:slug/document-images` | Project edit | `multipart/form-data` with `file` and `documentId` | `201` with `DocumentImageInfo` |
| `GET` | `/api/document-images/:imageId` | Project read | None | `200` with image bytes |

### Error responses

| Status | `errorCode` | When |
| --- | --- | --- |
| `400` | `validation_failed` | Request body, path or multipart fields fail validation |
| `400` | `invalid_document_image_type` | Image is empty or its MIME type is not PNG, JPEG, WebP or GIF |
| `400` | `document_parent_required` | Creating a document without `parentId` |
| `400` | `document_move_invalid` | Moving a document into itself or one of its descendants |
| `400` | `document_type_not_allowed` | Type is not allowed for the parent, during a move, on `SECTION` creation/change, or when a type change conflicts with existing children |
| `400` | `document_dates_invalid` | Mandatory dates are missing for `STORY`/`EVENT`, dates are invalid or inverted, or dates are supplied for another type |
| `401` | Shared auth errors | Missing, invalid or expired bearer credentials |
| `403` | `edit_forbidden` | Accessible project requires edit rights for the mutation, including moving a document |
| `403` | `document_system_protected` | Renaming, moving, changing type, icon or dates, or deleting a built-in section |
| `404` | `project_not_found` | Project does not exist or is private without access |
| `404` | `document_not_found` | Document does not exist in the project |
| `404` | `document_parent_not_found` | Parent document does not exist in the project |
| `404` | `document_image_not_found` | Image does not exist, its S3 object is missing or the project is inaccessible |
| `413` | `payload_too_large` | Multipart image exceeds the 5 MB limit |
| `413` | `document_image_too_large` | Service-side image size check fails |

## Data formats

### Enums

- `DocumentType`: `NOTE`, `SECTION`, `CHARACTER`, `LOCATION`, `PLANET`, `RACE`, `FACTION`, `ITEM`, `EVENT`, `STORY`, `TIMELINE`; default `NOTE`. `SECTION` is internal to built-in sections; selectable user types exclude it.
- `DocumentSystemKey`: `PROJECT_DESCRIPTION`, `ENVIRONMENT`, `PLOT`; nullable on user documents, unique per project when present.
- `Document.icon` is a nullable string with API maximum 32 characters after trimming. Empty or whitespace-only values are stored as `null` and display falls back to the type default icon.

### Database models

`Document`:

| Field | Type | Rules |
| --- | --- | --- |
| `id` | integer | Primary key, auto-incremented |
| `projectId` | integer | Foreign key to `Project.id`, cascade delete |
| `parentId` | integer or `null` | Self-relation to `Document.id`, cascade delete |
| `position` | integer | Sibling order, default `0` |
| `type` | enum | `DocumentType`, default `NOTE` |
| `systemKey` | enum or `null` | `DocumentSystemKey` for built-in root sections; unique with `projectId` |
| `icon` | string or `null` | Optional custom icon |
| `title` | string | Required, API maximum 200 characters; default Russian label for built-in sections |
| `content` | string | Markdown, default empty string, API maximum 1,000,000 characters |
| `startDate` | date-only or `null` | Mandatory `YYYY-MM-DD` start date for `STORY`/`EVENT`; `null` for other types |
| `endDate` | date-only or `null` | Mandatory `YYYY-MM-DD` end date for `STORY`/`EVENT`, `endDate >= startDate`; `null` for other types |
| `createdAt`, `updatedAt` | timestamp | Creation and update times |

`Document` has indexes on `projectId` and `parentId` and a unique constraint on `(projectId, systemKey)`.

`DocumentImage`:

| Field | Type | Rules |
| --- | --- | --- |
| `id` | integer | Primary key, auto-incremented |
| `projectId` | integer | Foreign key to `Project.id`, cascade delete |
| `documentId` | integer | Foreign key to `Document.id`, cascade delete |
| `storageKey` | string | S3 object key |
| `mimeType` | string | Stored image MIME type |
| `size` | integer | Byte size of the uploaded file |
| `createdAt` | timestamp | Upload time |

`DocumentImage` has indexes on `projectId` and `documentId`.

Implemented document data relationships:

```mermaid
erDiagram
    PROJECT ||--o{ DOCUMENT : contains
    PROJECT ||--o{ DOCUMENT_IMAGE : owns
    DOCUMENT ||--o{ DOCUMENT : has_children
    DOCUMENT ||--o{ DOCUMENT_IMAGE : embeds

    DOCUMENT {
        int id PK
        int projectId FK
        int parentId FK
        int position
        DocumentType type
        DocumentSystemKey systemKey
        string icon
        string title
        string content
        date startDate
        date endDate
        timestamp createdAt
        timestamp updatedAt
    }
    DOCUMENT_IMAGE {
        int id PK
        int projectId FK
        int documentId FK
        string storageKey
        string mimeType
        int size
        timestamp createdAt
    }
```

### API objects

`DocumentSummary`:

```json
{
  "id": 12,
  "projectId": 3,
  "parentId": null,
  "position": 0,
  "type": "SECTION",
  "systemKey": "PROJECT_DESCRIPTION",
  "icon": null,
  "title": "Описание проекта",
  "startDate": null,
  "endDate": null,
  "createdAt": "2026-01-01T00:00:00.000Z",
  "updatedAt": "2026-01-01T00:00:00.000Z"
}
```

`DocumentDetail` extends `DocumentSummary` with Markdown `content`:

```json
{
  "id": 12,
  "projectId": 3,
  "parentId": null,
  "position": 0,
  "type": "SECTION",
  "systemKey": "PROJECT_DESCRIPTION",
  "icon": null,
  "title": "Описание проекта",
  "content": "# Описание\n\n![Татуин](/api/document-images/5)\n",
  "startDate": null,
  "endDate": null,
  "createdAt": "2026-01-01T00:00:00.000Z",
  "updatedAt": "2026-01-01T00:00:00.000Z"
}
```

`DocumentImageInfo`:

```json
{
  "id": 5,
  "url": "/api/document-images/5",
  "mimeType": "image/png",
  "size": 102400,
  "createdAt": "2026-01-01T00:00:00.000Z"
}
```

### Request validation

- Create document: `title` is required, trimmed, non-empty and at most 200 characters; `type` is optional `DocumentType`; `icon` is optional string trimmed and at most 32 characters; `startDate` and `endDate` are optional `YYYY-MM-DD` strings; `parentId` is required integer at least 1. Unknown fields are rejected. `RULE` and `SECTION` are rejected (`validation_failed` for `RULE`, `document_type_not_allowed` for `SECTION`).
- Update document: `title`, `content`, `type`, `icon`, `startDate` and `endDate` are optional. `title` is trimmed, non-empty and at most 200 characters; `content` is a string at most 1,000,000 characters; `type` is a `DocumentType`; `icon` is a string at most 32 characters; dates use `YYYY-MM-DD`. Empty or whitespace-only `icon` becomes `null`. Unknown fields are rejected. An update without changes returns the current detail unchanged. For built-in sections, any `title`, `type`, `icon`, `startDate` or `endDate` field returns `document_system_protected`; content-only updates are allowed. `STORY`/`EVENT` require both dates, other types reject dates, and changing away from `STORY`/`EVENT` clears stored dates.
- Move document: `parentId` and `position` are required integers with `parentId >= 1` and `position >= 0`. The requested position is clamped to the target sibling count. Unknown fields are rejected with `validation_failed`; built-in documents are rejected with `document_system_protected` before target validation, and self or descendant targets are rejected with `document_move_invalid`.
- Upload image: `documentId` is required integer at least 1; `file` is required and limited to 5 MB and one file. Allowed MIME types are `image/png`, `image/jpeg`, `image/webp` and `image/gif`.

## Acceptance criteria

- Every project, including projects created through the API and existing projects migrated by the database migration, has exactly three built-in root sections: `PROJECT_DESCRIPTION`, `ENVIRONMENT` and `PLOT`, at positions `0`, `1` and `2`. `SECTION` and `RULE` are not selectable user types.
- `GET /api/projects/:slug/documents` returns flat summaries for all documents in the project ordered deterministically with `startDate`/`endDate`; the sidebar renders the tree with right-aligned expand/collapse chevrons, hidden system-section icons in the sidebar only, localized built-in section titles, active highlighting, automatic expansion of active ancestors and loading, empty, error and retry states.
- Edit users can create child documents only where the parent allows the selected type, with title, optional icon and mandatory dates for `STORY`/`EVENT`; rename and edit properties of non-system documents with allowed types and dates; and delete non-system documents only after confirmation. Built-in sections offer only child creation and reject metadata/date changes and deletion with `document_system_protected`. Read-only users see no edit actions, and mutations return `edit_forbidden` for them.
- Hierarchy and date rules are enforced by the backend and mirrored in the UI: incompatible parent/child types or type changes return `document_type_not_allowed`, missing or invalid dates return `document_dates_invalid`, and dates are hidden for non-dated types. Plot siblings sort chronologically and `STORY`/`EVENT` pages include chronological previous/next navigation with edge buttons disabled.
- Document creation requires `parentId`, appends after siblings, rejects invalid titles, missing parents and root creation, and navigates to the new document page. Deleting a document cascades descendants and images, removes stored S3 objects best-effort and leaves the project page when the active document was deleted.
- Edit users can move non-system documents by drag-and-drop in the sidebar: reordering before or after a sibling, reparenting inside a valid target as the last child, and dragging onto built-in sections where the hierarchy allows it. Built-in sections cannot be dragged; read-only users cannot drag or see drop indicators. Moves preserve document type, dates and subtree, normalize sibling positions transactionally and return the updated summaries; invalid targets are ignored and server failures show a localized error with the tree unchanged. Dated `STORY`/`EVENT` siblings in `PLOT` remain chronologically ordered and do not offer positional before/after drops.
- Document page route `/app/project/:slug/docs/:documentId` loads the document and its project, shows loading, error, not-found and read-only states, and displays localized type, icon, title and save status. Switching documents in the same project keeps the project shell and page component mounted without a full-page loading flash.
- Milkdown/Crepe is lazy-loaded, follows theme, locale and read-only state, preserves Markdown source while unchanged, disables TopBar, AI, Mdx and Mermaid features, and destroys on unmount.
- Edits autosave after 1000 ms, show saving/saved/error statuses, save immediately on `Cmd/Ctrl+S`, retry after errors, flush pending changes on document navigation and unmount, and never send autosave requests in read-only mode.
- Image upload accepts PNG, JPEG, WebP and GIF up to 5 MB, rejects SVG, empty files and oversized uploads with localized errors, stores bytes under `projects/<projectId>/documents/<uuid>.<ext>`, saves metadata and returns `/api/document-images/<id>`.
- Uploaded images display through the authenticated blob proxy with caching and revocation; external URLs remain untouched; missing or inaccessible images return `document_image_not_found`.
- Russian and English documentation, UI strings and errors match. Automated backend and frontend tests cover the requirements and pass.
