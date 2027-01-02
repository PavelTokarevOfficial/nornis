# About project

## Purpose

Nornis is a web service for creating fictional universes for games, books and other creative works. A project is the workspace container where an author defines a fictional world and its characters, then develops coherent plots with an AI screenwriter.

## Audience and context

The service is intended for authors, screenwriters, game designers and worldbuilders working individually or in teams. Users work inside projects. A project contains the fictional world content (genre, rules, lore), characters (personality, facts, features) and AI-assisted plots.

## Goals and success criteria

- Provide a single project workspace for world rules, lore, characters and stories.
- Generate plots that respect world rules and character traits.
- Make AI act as a creative partner that finds contradictions and offers alternatives.

The MVP success criterion: a user can sign in with a seeded account, create and configure a project, manage its visibility and members, fill its document tree with Markdown documents and images, and use the workspace AI chat to create, edit and delete project documents from natural-language prompts.

## Key capabilities (MVP)

- Public landing page with a project description (SSR/SSG) and the application itself.
- Authentication with access and refresh tokens, seeded accounts, `ADMIN` / `USER` roles and unique user nicknames.
- User profile under `/app/profile/info`: nickname, email with current-password confirmation, password change without the old password, avatar cropper/upload and read-only role; avatars appear in the `/app` topbar, profile, project-shell user menu and `/app` project cards, with nickname tooltips on project cards.
- Project workspaces: `/app` project cards, creation and settings with title, description, generated slug, visibility and S3 cover uploads.
- Public and private projects; the owner manages members and stored `READ` / `EDIT` permissions.
- Project documents: a hierarchical document tree in the project sidebar with three built-in non-deletable virtual root sections per project backed by lazy `ProjectSection` rows, ten selectable document types plus internal `SECTION` with Lucide component icons, unrestricted placement of any selectable type under any document or section, mandatory date ranges and chronological navigation for `STORY`/`EVENT` in the Plot subtree, a lazy-loaded Milkdown/Crepe Markdown editor with autosave and project-scoped image uploads served with access control.
- Workspace AI assistant: a fixed chat panel on every project page for the owner and `EDIT` members, personal chats per project and user, streaming responses with visible tool steps, awareness of the currently open document, and immediate creation, editing and deletion of project documents from prompts through document tools that follow project access, date and built-in-section rules.
- Russian and English interface.
- AI provider: ProxyAPI streaming API with a seeded database model catalogue and per-chat model selection.

## AI screenwriter

AI MUST act as a screenwriter and creative partner, not a plain text generator. System prompts configure these competencies:

1. Dramaturgy — story structure, conflict, tension, climax and resolution.
2. Characters — personality, motivation, psychology, relationships and development.
3. Worldbuilding — lore, history, culture, world laws and their effect on events.
4. Narrative — intrigue, plot twists, atmosphere, symbolism and information reveal.
5. Causal reasoning — every event has a reasoned cause and consequence.
6. Creativity — original ideas, unexpected solutions and plot moves.
7. Critical thinking — finding plot holes and contradictions, reasoned critique and alternative proposals.

AI capabilities are delivered through workspace chats described in [AI workspace chats](./specifications/ai/ai-chats). The assistant can build a world and a dated story from one high-level prompt, edit the currently open document and delete documents only on explicit request. Document tools delegate to `DocumentsService`, so AI changes follow the same project access, date and system-section rules as manual editing.

## Out of scope for MVP

- Email delivery and email invitations; invite links are deferred until a later feature.
- Public registration, password recovery by email, account deletion and user editing of roles.
- Server-side cover resizing, cropping, format conversion and image dimension or aspect-ratio validation.
- Enforcing `READ` / `EDIT` project permissions outside document editing and AI operations; project settings and membership management remain owner-only.
- Wiki-links, backlink graph, semantic search and MCP integration.
- Shared AI chats between project members, chat renaming in the UI, AI document image uploads, provider management UI and model management UI beyond selecting a seeded model.
- Usage limits and billing.
- Interface languages other than Russian and English.
- Production deployment and production infrastructure beyond local Docker development.

## Constraints

- The application runs in Docker using Docker Compose.
- Data is stored in PostgreSQL; files use S3-compatible storage.
- AI orchestration and system prompts live in the backend; the frontend only calls the API.
- AI models MUST be selectable from a seeded database catalogue to test different models through ProxyAPI.
- The AI provider key is configured through environment variables and stays empty in the tracked `.env.example`. A missing key MUST NOT block application startup and MUST return a configuration error when sending AI messages.

## Product decisions

- AI screenwriter competencies are a core product requirement. Reason: plot quality and logic distinguish the service. Consequence: prompts and the generation pipeline require dedicated design and testing.
- `Project` is the domain workspace container; the fictional world is project content introduced later. Reason: projects already exist as user workspaces before worldbuilding entities are designed. Consequence: all layers use `Project`, and "world" is reserved for project content.
- Projects can be public or private. Public projects are readable by all authenticated users; private projects are readable only by the owner and members. Invite-based access is deferred. Reason: support public discovery and private teamwork with owner control first. Consequence: access checks are mandatory on every project endpoint, and invite links require a separate feature.
- Only the project owner manages settings and members; the owner cannot be removed or demoted. Member permissions `READ` / `EDIT` are enforced for project documents: the owner and `EDIT` members can edit documents and upload images, while `READ` members view them read-only. Reason: ownership keeps project administration simple while stored permissions enable collaborative content editing. Consequence: member management UI remains owner-only, and read-only users cannot mutate documents.
- Profile editing is available from the `/app` topbar user menu only; project pages keep their sidebar without a profile link. Nickname, avatar and password can be changed by the signed-in user, email changes require the current password, and role stays administrator-controlled through direct database changes for now. Avatars are cropped to a square in the browser and stored in S3 as PNG/JPEG/WebP; project cards display stored avatars with initials fallback and nickname tooltips on hover, while member management lists remain text-based. Reason: users need self-service account maintenance without introducing email verification, role delegation or media processing services. Consequence: profile access is tied to the `/app` topbar, avatar bytes are stored without server-side cropping and role changes remain manual.
- Accounts are created only by the seeder with fixed credentials and nicknames in code: `admin@gmail.com` / `admin` with nickname `admin` and role `ADMIN`, and `user@gmail.com` / `user` with nickname `user` and role `USER`. Reason: authentication and member lookup need stable accounts before public registration and account management are designed, and simple seed credentials are enough for MVP development. Consequence: there is no public registration or `register` endpoint, seed data is not configured through environment variables, soft-deleted accounts are never recreated by the seeder, and the unique nickname is used for user search and member management.
- Roles `ADMIN` and `USER` exist from the start, but currently have identical access. Reason: role-specific capabilities will be added later without changing account data. Consequence: authorization goes through a policy that can gain role rules later.
- Covers are uploaded as original JPEG, PNG or WebP files up to 10 MB and stored in S3 without server processing; the UI renders them in a 16:9 frame with `object-cover`. Reason: keep media handling simple and defer image processing. Consequence: display cropping happens in the browser and validation is limited to file type and size.
- Project content is organized as a tree of documents using `parentId` for nested documents, `sectionKey` for top-level documents in a built-in section and sibling `position`, rather than separate folders. Any selectable document type except `SECTION` can be created, moved or type-changed under any document or built-in section, including inside `NOTE`; `RULE` is removed. Each project exposes three built-in virtual root sections (`PROJECT_DESCRIPTION` / «Описание проекта», id `-1`; `ENVIRONMENT` / «Окружение», id `-2`; `PLOT` / «Сюжет», id `-3`) that never create `Document` rows. Their content and images live in sparse `ProjectSection` rows created lazily only when the section receives non-empty content or an image and cleaned up when empty and imageless; the sections cannot be renamed, moved, type-changed, date-changed or deleted and are localized in the UI, while every new document targets exactly one parent document or section. `STORY` and `EVENT` carry mandatory `YYYY-MM-DD` start and end dates, are sorted chronologically inside the Plot subtree and expose previous/next navigation across all Plot stories and events. Reason: unrestricted placement keeps the document tree flexible while sparse section storage avoids empty system rows in every project, and dates make plot documents navigable in narrative order. Consequence: the backend reserves `SECTION` for virtual roots, validates required dates and target selection, and protects built-in section metadata; the UI offers all selectable types anywhere and hides date fields for other types; sidebar chevrons sit to the right of titles and system-section icons are hidden only in the sidebar; the API rejects rootless creation and protects built-in section metadata; edit users can move and reorder non-system documents by drag-and-drop in the sidebar, while built-in sections are not draggable but accept any selectable child type and Plot dated siblings remain chronologically ordered.
- Documents store standard Markdown produced by Milkdown/Crepe, loaded lazily on the document page. Reason: Markdown keeps content portable and the editor bundle out of the initial application. Consequence: Crepe is the single editing surface, and content is saved through debounced autosave with explicit `Cmd/Ctrl+S`.
- The document route key depends on the project slug rather than the document id. Reason: switching documents should update only the editor content and avoid remounting the whole project page and sidebar. Consequence: `ProjectShell` and the sidebar keep their state across document switches, while the editor is recreated per document id.
- Document images are uploaded as original PNG, JPEG, WebP or GIF files up to 5 MB, stored under `projects/<projectId>/documents/<uuid>.<ext>`, tracked in `DocumentImage` and referenced by stable `/api/document-images/<id>` URLs. Reason: URLs must survive project slug changes and image access must follow project access. Consequence: images are served through an authenticated endpoint and rendered via blob URLs, and deleting a document subtree removes its stored images best-effort.
- Workspace AI chats are personal per project and user and are available only to the project owner and `EDIT` members through a fixed panel in `widgets/project-shell`; `READ` members and public non-members do not see the panel and receive `403 edit_forbidden` from AI endpoints. The panel flushes pending editor changes before sending, sends the active document id, updates the document tree after mutating tool steps, reloads an updated active document and navigates to the project page when the active document is deleted. Reason: authors need one conversation surface across the workspace while project content remains protected by the same permissions as manual editing. Consequence: chat history is isolated per user, chats can be deleted only by their owner, and AI behavior depends on the currently open document context.
- AI chats are stored in PostgreSQL as `AiChat` and `AiMessage` records with tool steps persisted as JSON, and the available models are stored in `AiModel` with a display name and unique provider key; `AiChat.modelId` stores the selected model and becomes `null` if that model is removed. The idempotent seeder creates the current DeepSeek V4.1 Flash 1214 model and the cheaper DeepSeek V4 Flash model, skipping existing keys. The first user message derives the chat title, normalized to at most 120 characters; the chat list is ordered by update time; deleting a chat cascades to its messages without touching documents. Partial assistant text and completed steps are saved when generation is stopped or fails. Reason: history must survive reloads, show what the assistant actually changed and let authors compare models without changing configuration. Consequence: chat history and model selection are part of the project database and require the AI chats and AI models migrations.
- The backend owns the AI provider through `AiProvider` and `ProxyApiProvider`, with ProxyAPI streaming `/chat/completions`. Each message uses the `key` of the chat's selected `AiModel`; an unset or deleted selection falls back to the model matching `AI_MODEL` (default `deepseek/deepseek-v4.1-flash-1214`), and a missing matching row returns `503 ai_model_not_configured`. `PROXYAPI_API_KEY` is optional and empty in `.env.example`; with an empty key the application starts and chat CRUD works, while sending returns `503 ai_not_configured`. The frontend loads the catalogue, persists per-chat model choice and consumes NDJSON events from backend endpoints. Reason: provider credentials and orchestration stay on the server, authors can switch between the seeded current and cheaper models per chat, and tests can replace the provider via `AI_PROVIDER` without network calls. Consequence: model rows and selected chat models live in PostgreSQL and AI message sending requires a configured ProxyAPI key.
- AI document operations use tools `list_documents`, `get_document`, `create_document`, `update_document` and `delete_document` that delegate to `DocumentsService` and follow the same access, date, system-section and permission rules as direct editing. Deletion executes immediately when the assistant calls `delete_document`, appears as a visible tool step and is instructed by the system prompt to happen only on explicit user request. A single prompt can create a world and a dated story in one turn. Reason: the assistant must extend project documents without bypassing document invariants. Consequence: invalid tool calls return document errors to the model, appear as failed steps in the chat and can be corrected within the same response.
- All components run in Docker. Reason: a reproducible environment. Consequence: development and checks go through Docker Compose.
