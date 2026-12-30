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
- Add suitable shadcn-vue components with the CLI: `npx shadcn-vue@latest add <component>`. Components MUST be placed in `app/shared/ui/` according to `components.json`.
- Use shared components through the public API in `app/shared/ui/index.ts`. Features and pages MUST NOT copy component code or create duplicate primitives.
- Do not add components that are not used by the current task.
- Keep generated components simple. Remove decorations that conflict with these rules, including shadows.
- Use semantic color tokens from `app/assets/css/main.css` (`bg-background`, `text-foreground`, `bg-primary`, `text-muted-foreground`, and others) instead of hardcoded colors.

## Layout

- Only the landing page has a header.
- The login and application pages MUST NOT have a header. They show a back-to-home control and theme and locale switchers in a minimal top row.

## Theme

- The application supports light and dark themes. The active theme is controlled by the `dark` class on the `<html>` element.
- Theme variables are defined in `app/assets/css/main.css` using shadcn-vue CSS variables.
- The initial theme MUST be applied before hydration from the `nornis-theme` key in `localStorage`. When the key is missing or equals `auto`, the system color-scheme preference is used.
- The theme switcher is an icon-only control in the `app/features/theme-switcher` slice. It is placed in the landing header and in the top utility row of the login and application pages, toggles between light and dark themes and persists the choice.
- Theme control labels MUST be localized in Russian and English.

## Accent

- The accent color is warm yellow-orange.
- The tokens `--primary`, `--primary-foreground`, `--ring` and their sidebar equivalents define the accent for both themes.
- Use the accent for primary actions, focus states and highlights. Large surfaces SHOULD remain neutral.

## Dependencies and constraints

- [Architecture](./) — application structure and frontend layers.
- [About project](../about) — product context.
- [Documentation Writing Standard](../foundation/documentation-standard) — rules for this document.
