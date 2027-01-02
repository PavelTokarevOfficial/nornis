# UI style

## Purpose

This document defines the visual and component conventions for the Nornis frontend.

## Scope

The rules apply to the Nuxt application under `project/frontend/app/` and its shared styles in `project/frontend/app/assets/css/main.css`.

## Principles

- Start with the simplest working UI unless the developer explicitly asks for a more complex solution.
- Keep the interface minimal.
- Do not add decorative blocks, extra containers, banners or other UI elements without a functional need.
- Do not use shadows on cards, buttons, overlays or other components.
- Prefer spacing, typography, borders and design tokens over decoration.

## Components and shadcn-vue

- Before creating a custom component, check whether a suitable component exists in shadcn-vue.
- Add suitable shadcn-vue components with the CLI: `npx shadcn-vue@latest add <component>`. Components MUST be placed in `shared/ui/` according to `components.json`.
- Use shared components through the public API in `shared/ui/index.ts`. Features and pages MUST NOT copy component code or create duplicate primitives.
- Do not add components that are not used by the current task.
- Keep generated components simple. Remove decorations that conflict with these rules, including shadows.
- Use semantic color tokens from `app/assets/css/main.css` (`bg-background`, `text-foreground`, `bg-primary`, `text-muted-foreground`, and others) instead of hardcoded colors.
- Application screens use shared shadcn-vue primitives for the sidebar, menus, dialogs, forms, selects, tables and avatars. Form components integrate with `vee-validate` state and show localized validation messages.

## Markdown content

- Rendered Markdown uses the shared `MarkdownContent` component in `shared/ui/markdown` and the `renderMarkdown` helper in `shared/lib`.
- Markdown rendering MUST NOT execute raw HTML or unsafe link protocols; external links MUST open in a new tab with `noopener noreferrer nofollow`.
- Markdown elements MUST use semantic theme tokens, compact typography spacing and borders without shadows. Assistant chat replies are rendered as Markdown, while user messages stay plain text.

## Layout

- Only the landing page has a header.
- The login page MUST NOT have a header. Its top row shows a back-to-landing control and theme and locale switchers.
- The `/app` projects page and profile pages MUST NOT have a page header. They share the `/app` top row with a logo linking to `/app`, theme and locale switchers, and an avatar dropdown with account details, an active "Profile" item linking to `/app/profile/info` and sign-out. Projects are shown as cards in a responsive grid.
- Project pages MUST NOT have a header. They use a compact shadcn-vue sidebar with the logo at the top linking to `/app`, a collapse control and a bottom user menu with the user's avatar, theme and language submenus, owner-only project settings and members actions, and sign-out. The sidebar collapses to an icon-only width and hides text labels. On mobile, the sidebar opens as a sheet. The main project workspace is intentionally empty until project content is implemented. Project sidebar and project user menu MUST NOT include a profile link.
- Profile pages use the shared `/app` top row and a profile shell with a left section list and right content area instead of the project sidebar. The section list stacks above the content on narrow screens. Only "User information" is available at `/app/profile/info`; `/app/profile` redirects there.

## Project cards and covers

- Project cards show a 16:9 cover at the top, followed by title, optional description, visibility and owner and member avatars with stored images or initials fallback. Hovering or focusing an avatar shows the user's nickname in a tooltip; hidden members are summarized as `+N` with their nicknames in a tooltip.
- A cover MUST use an `aspect-video` frame with `object-cover`. When a project has no cover or loading fails, the frame shows a placeholder icon.
- Covers are stored as original files without server-side resizing or cropping; the interface performs display cropping through `object-cover`.

## Avatars

- User avatars render in the `/app` topbar, the profile page, the project-shell user menu and `/app` project cards, with initials as fallback. Project card avatars use the shared `Tooltip` component to show nicknames on hover or focus.
- The profile avatar control opens a square crop dialog using `vue-advanced-cropper` and uploads a square PNG of at most 512×512. The dialog shows upload errors and stays open while saving or after a failure.
- Stored avatars are fetched as authenticated blobs through the shared API client and rendered through the shared `UserAvatar` component using object URLs that are revoked on change and unmount. A missing or failed avatar falls back to initials.

## Theme

- The application supports light and dark themes. The active theme is controlled by the `dark` class on the `<html>` element.
- Theme variables are defined in `app/assets/css/main.css` using shadcn-vue CSS variables.
- The initial theme MUST be applied before hydration from the `nornis-theme` key in `localStorage`. When the key is missing or equals `auto`, the system color-scheme preference is used.
- The theme switcher is an icon-only control in the `features/theme-switcher` slice. It is placed in the landing header, the top utility row of the login page and the shared `/app` top row used on `/app` and profile pages. In the project sidebar user menu, light and dark themes are selected from a submenu. The choice persists.
- Theme control labels MUST be localized in Russian and English.

## Accent

- The accent color is warm yellow-orange.
- The tokens `--primary`, `--primary-foreground`, `--ring` and their sidebar equivalents define the accent for both themes.
- Use the accent for primary actions, focus states and highlights. Large surfaces SHOULD remain neutral.

## Dependencies and constraints

- [Architecture](./) — application structure and frontend layers.
- [About project](../about) — product context.
- [Documentation Writing Standard](../foundation/documentation-standard) — rules for this document.
