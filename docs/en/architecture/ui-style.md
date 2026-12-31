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
- Project screens use shared shadcn-vue primitives for the sidebar, menus, dialogs, forms, selects, tables and avatars. Form components integrate with `vee-validate` state and show localized validation messages.

## Layout

- Only the landing page has a header.
- The login page MUST NOT have a header. Its top row shows a back-to-landing control and theme and locale switchers.
- The `/app` projects page MUST NOT have a header. Its top row shows a logo linking to `/app`, theme and locale switchers, and an avatar dropdown with account details, an inactive "Settings" item and sign-out. Projects are shown as cards in a responsive grid.
- Project pages MUST NOT have a header. They use a compact shadcn-vue sidebar with the logo at the top linking to `/app`, a collapse control and a bottom user menu with theme and language submenus, owner-only project settings and members actions, and sign-out. The sidebar collapses to an icon-only width and hides text labels. On mobile, the sidebar opens as a sheet. The main project workspace is intentionally empty until project content is implemented.
- `/app/profile` is not part of the current interface.

## Project cards and covers

- Project cards show a 16:9 cover at the top, followed by title, optional description, visibility and member avatars with initials.
- A cover MUST use an `aspect-video` frame with `object-cover`. When a project has no cover or loading fails, the frame shows a placeholder icon.
- Covers are stored as original files without server-side resizing or cropping; the interface performs display cropping through `object-cover`.

## Theme

- The application supports light and dark themes. The active theme is controlled by the `dark` class on the `<html>` element.
- Theme variables are defined in `app/assets/css/main.css` using shadcn-vue CSS variables.
- The initial theme MUST be applied before hydration from the `nornis-theme` key in `localStorage`. When the key is missing or equals `auto`, the system color-scheme preference is used.
- The theme switcher is an icon-only control in the `features/theme-switcher` slice. It is placed in the landing header and in the top utility rows of the login and `/app` pages. In the project sidebar user menu, light and dark themes are selected from a submenu. The choice persists.
- Theme control labels MUST be localized in Russian and English.

## Accent

- The accent color is warm yellow-orange.
- The tokens `--primary`, `--primary-foreground`, `--ring` and their sidebar equivalents define the accent for both themes.
- Use the accent for primary actions, focus states and highlights. Large surfaces SHOULD remain neutral.

## Dependencies and constraints

- [Architecture](./) — application structure and frontend layers.
- [About project](../about) — product context.
- [Documentation Writing Standard](../foundation/documentation-standard) — rules for this document.
