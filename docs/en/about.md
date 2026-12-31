# About project

## Purpose

Nornis is a web service for creating fictional universes for games, books and other creative works. A project is the workspace container where an author defines a fictional world and its characters, then develops coherent plots with an AI screenwriter.

## Audience and context

The service is intended for authors, screenwriters, game designers and worldbuilders working individually or in teams. Users work inside projects. A project contains the fictional world content (genre, rules, lore), characters (personality, facts, features) and AI-assisted plots.

## Goals and success criteria

- Provide a single project workspace for world rules, lore, characters and stories.
- Generate plots that respect world rules and character traits.
- Make AI act as a creative partner that finds contradictions and offers alternatives.

The MVP success criterion: a user can sign in with a seeded account, create and configure a project, manage its visibility and members, and fill its document tree with Markdown documents and images. AI plot generation is added inside the project by subsequent features.

## Key capabilities (MVP)

- Public landing page with a project description (SSR/SSG) and the application itself.
- Authentication with access and refresh tokens, seeded accounts, `ADMIN` / `USER` roles and unique user nicknames.
- User profile under `/app/profile/info`: nickname, email with current-password confirmation, password change without the old password, avatar cropper/upload and read-only role; avatars appear in the `/app` topbar, profile, project-shell user menu and `/app` project cards, with nickname tooltips on project cards.
- Project workspaces: `/app` project cards, creation and settings with title, description, generated slug, visibility and S3 cover uploads.
- Public and private projects; the owner manages members and stored `READ` / `EDIT` permissions.
- Project documents: a hierarchical document tree in the project sidebar with three built-in non-deletable root sections per project, ten selectable document types plus internal `SECTION` with default icons, enforced type hierarchy rules, mandatory date ranges and chronological navigation for `STORY`/`EVENT` in the Plot subtree, a lazy-loaded Milkdown/Crepe Markdown editor with autosave and project-scoped image uploads served with access control.
- AI-assisted plot generation.
- Russian and English interface.
- AI provider: ProxyAPI with configurable model selection.

## AI screenwriter

AI MUST act as a screenwriter and creative partner, not a plain text generator. System prompts configure these competencies:

1. Dramaturgy — story structure, conflict, tension, climax and resolution.
2. Characters — personality, motivation, psychology, relationships and development.
3. Worldbuilding — lore, history, culture, world laws and their effect on events.
4. Narrative — intrigue, plot twists, atmosphere, symbolism and information reveal.
5. Causal reasoning — every event has a reasoned cause and consequence.
6. Creativity — original ideas, unexpected solutions and plot moves.
7. Critical thinking — finding plot holes and contradictions, reasoned critique and alternative proposals.

## Out of scope for MVP

- Email delivery and email invitations; invite links are deferred until a later feature.
- Public registration, password recovery by email, account deletion and user editing of roles.
- Server-side cover resizing, cropping, format conversion and image dimension or aspect-ratio validation.
- Enforcing `READ` / `EDIT` project permissions outside document editing; project settings and membership management remain owner-only.
- Wiki-links, backlink graph, AI context and MCP integration for project documents; drag-and-drop document reordering.
- Usage limits and billing.
- Interface languages other than Russian and English.
- Production deployment and production infrastructure beyond local Docker development.

## Constraints

- The application runs in Docker using Docker Compose.
- Data is stored in PostgreSQL; files use S3-compatible storage.
- AI orchestration and system prompts live in the backend; the frontend only calls the API.
- The AI model MUST be configurable to test different models through ProxyAPI.

## Product decisions

- AI screenwriter competencies are a core product requirement. Reason: plot quality and logic distinguish the service. Consequence: prompts and the generation pipeline require dedicated design and testing.
- `Project` is the domain workspace container; the fictional world is project content introduced later. Reason: projects already exist as user workspaces before worldbuilding entities are designed. Consequence: all layers use `Project`, and "world" is reserved for project content.
- Projects can be public or private. Public projects are readable by all authenticated users; private projects are readable only by the owner and members. Invite-based access is deferred. Reason: support public discovery and private teamwork with owner control first. Consequence: access checks are mandatory on every project endpoint, and invite links require a separate feature.
- Only the project owner manages settings and members; the owner cannot be removed or demoted. Member permissions `READ` / `EDIT` are enforced for project documents: the owner and `EDIT` members can edit documents and upload images, while `READ` members view them read-only. Reason: ownership keeps project administration simple while stored permissions enable collaborative content editing. Consequence: member management UI remains owner-only, and read-only users cannot mutate documents.
- Profile editing is available from the `/app` topbar user menu only; project pages keep their sidebar without a profile link. Nickname, avatar and password can be changed by the signed-in user, email changes require the current password, and role stays administrator-controlled through direct database changes for now. Avatars are cropped to a square in the browser and stored in S3 as PNG/JPEG/WebP; project cards display stored avatars with initials fallback and nickname tooltips on hover, while member management lists remain text-based. Reason: users need self-service account maintenance without introducing email verification, role delegation or media processing services. Consequence: profile access is tied to the `/app` topbar, avatar bytes are stored without server-side cropping and role changes remain manual.
- Accounts are created only by the seeder with fixed credentials and nicknames in code: `admin@gmail.com` / `admin` with nickname `admin` and role `ADMIN`, and `user@gmail.com` / `user` with nickname `user` and role `USER`. Reason: authentication and member lookup need stable accounts before public registration and account management are designed, and simple seed credentials are enough for MVP development. Consequence: there is no public registration or `register` endpoint, seed data is not configured through environment variables, soft-deleted accounts are never recreated by the seeder, and the unique nickname is used for user search and member management.
- Roles `ADMIN` and `USER` exist from the start, but currently have identical access. Reason: role-specific capabilities will be added later without changing account data. Consequence: authorization goes through a policy that can gain role rules later.
- Covers are uploaded as original JPEG, PNG or WebP files up to 10 MB and stored in S3 without server processing; the UI renders them in a 16:9 frame with `object-cover`. Reason: keep media handling simple and defer image processing. Consequence: display cropping happens in the browser and validation is limited to file type and size.
- Project content is organized as a tree of documents using `parentId` and sibling `position` rather than separate folders. Document types define a strict hierarchy: `PROJECT_DESCRIPTION` accepts only `NOTE`; `ENVIRONMENT` accepts `TIMELINE` and `NOTE`; `PLOT` accepts `STORY`, `EVENT` and `NOTE`; `STORY` accepts `EVENT` and `NOTE`; `EVENT` accepts only `NOTE`; world levels are `TIMELINE` (1), `PLANET`/`LOCATION`/`RACE`/`FACTION` (2), `CHARACTER`/`ITEM` (3) with strictly lower child levels and no nested `TIMELINE`; `NOTE` is a universal leaf; `SECTION` is reserved for built-in roots and `RULE` is removed. Each project is created atomically with three built-in root sections (`PROJECT_DESCRIPTION` / «Описание проекта», `ENVIRONMENT` / «Окружение», `PLOT` / «Сюжет») identified by `Document.systemKey`, which cannot be renamed, moved, type-changed, icon-changed, date-changed or deleted and are localized in the UI, while new documents must be created inside an existing document or section. `STORY` and `EVENT` carry mandatory `YYYY-MM-DD` start and end dates, are sorted chronologically inside the Plot subtree and expose previous/next navigation across all Plot stories and events. Reason: hierarchy keeps worldbuilding and plot structures valid and dates make plot documents navigable in narrative order, while fixed root sections keep project content organized from the first visit without allowing empty root clutter. Consequence: the backend validates parent/child types, type changes against existing children, and dates; the UI filters type choices and hides date fields for other types; sidebar chevrons sit to the right of titles and system-section icons are hidden only in the sidebar; the API rejects root creation and protects built-in section metadata; drag-and-drop reordering is deferred while new documents append after siblings and Plot siblings follow chronological order.
- Documents store standard Markdown produced by Milkdown/Crepe, loaded lazily on the document page. Reason: Markdown keeps content portable and the editor bundle out of the initial application. Consequence: Crepe is the single editing surface, and content is saved through debounced autosave with explicit `Cmd/Ctrl+S`.
- The document route key depends on the project slug rather than the document id. Reason: switching documents should update only the editor content and avoid remounting the whole project page and sidebar. Consequence: `ProjectShell` and the sidebar keep their state across document switches, while the editor is recreated per document id.
- Document images are uploaded as original PNG, JPEG, WebP or GIF files up to 5 MB, stored under `projects/<projectId>/documents/<uuid>.<ext>`, tracked in `DocumentImage` and referenced by stable `/api/document-images/<id>` URLs. Reason: URLs must survive project slug changes and image access must follow project access. Consequence: images are served through an authenticated endpoint and rendered via blob URLs, and deleting a document subtree removes its stored images best-effort.
- All components run in Docker. Reason: a reproducible environment. Consequence: development and checks go through Docker Compose.
