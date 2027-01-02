# AI assistant

## Purpose

This group describes the workspace AI assistant that creates, edits and deletes project documents from natural-language chats.

## Scope

The group covers backend `ai` endpoints, the `AiProvider` abstraction and ProxyAPI adapter, the seeded database model catalogue and per-chat model selection, system prompts, tool-driven document operations, chat persistence, the workspace AI chat panel in `widgets/project-shell`, streaming client behavior and localized Russian and English strings.

AI document operations follow [Project documents](../documents/documents). Sharing chats between project members, chat renaming in the UI, AI image uploads, model management UI beyond selecting a seeded model and usage limits are out of scope.

## Specifications

- [AI workspace chats](./ai-chats)
