# About project

## Purpose

Nornis is a web service for creating fictional universes for games, books and other creative works. A project is the workspace container where an author defines a fictional world and its characters, then develops coherent plots with an AI screenwriter.

## Audience and context

The service is intended for authors, screenwriters, game designers and worldbuilders working individually or in teams. Users work inside projects. A project contains the fictional world content (genre, rules, lore), characters (personality, facts, features) and AI-assisted plots.

## Goals and success criteria

- Provide a single project workspace for world rules, lore, characters and stories.
- Generate plots that respect world rules and character traits.
- Make AI act as a creative partner that finds contradictions and offers alternatives.

The MVP success criterion: a user can sign in with a seeded account, create and configure a project, and manage its visibility and members. World content, characters and AI plot generation are added inside the project by subsequent features.

## Key capabilities (MVP)

- Public landing page with a project description (SSR/SSG) and the application itself.
- Authentication with access and refresh tokens, seeded accounts, `ADMIN` / `USER` roles and unique user nicknames.
- User profile under `/app/profile/info`: nickname, email with current-password confirmation, password change without the old password, avatar cropper/upload and read-only role; avatars appear in the `/app` topbar, profile, project-shell user menu and `/app` project cards, with nickname tooltips on project cards.
- Project workspaces: `/app` project cards, creation and settings with title, description, generated slug, visibility and S3 cover uploads.
- Public and private projects; the owner manages members and stored `READ` / `EDIT` permissions.
- Project world rules and lore, characters, and AI-assisted plot generation.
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
- Enforcing `READ` / `EDIT` project permissions; permissions are stored only.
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
- Only the project owner manages settings and members; the owner cannot be removed or demoted, and member permissions `READ` / `EDIT` are stored without enforcement yet. Reason: simple ownership model before collaborative permission rules are designed. Consequence: member UI is owner-only and permission checks remain a future change.
- Profile editing is available from the `/app` topbar user menu only; project pages keep their sidebar without a profile link. Nickname, avatar and password can be changed by the signed-in user, email changes require the current password, and role stays administrator-controlled through direct database changes for now. Avatars are cropped to a square in the browser and stored in S3 as PNG/JPEG/WebP; project cards display stored avatars with initials fallback and nickname tooltips on hover, while member management lists remain text-based. Reason: users need self-service account maintenance without introducing email verification, role delegation or media processing services. Consequence: profile access is tied to the `/app` topbar, avatar bytes are stored without server-side cropping and role changes remain manual.
- Accounts are created only by the seeder with fixed credentials and nicknames in code: `admin@gmail.com` / `admin` with nickname `admin` and role `ADMIN`, and `user@gmail.com` / `user` with nickname `user` and role `USER`. Reason: authentication and member lookup need stable accounts before public registration and account management are designed, and simple seed credentials are enough for MVP development. Consequence: there is no public registration or `register` endpoint, seed data is not configured through environment variables, soft-deleted accounts are never recreated by the seeder, and the unique nickname is used for user search and member management.
- Roles `ADMIN` and `USER` exist from the start, but currently have identical access. Reason: role-specific capabilities will be added later without changing account data. Consequence: authorization goes through a policy that can gain role rules later.
- Covers are uploaded as original JPEG, PNG or WebP files up to 10 MB and stored in S3 without server processing; the UI renders them in a 16:9 frame with `object-cover`. Reason: keep media handling simple and defer image processing. Consequence: display cropping happens in the browser and validation is limited to file type and size.
- All components run in Docker. Reason: a reproducible environment. Consequence: development and checks go through Docker Compose.
