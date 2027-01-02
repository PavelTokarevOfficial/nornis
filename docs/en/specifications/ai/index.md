# AI assistant

## Purpose

This group describes the workspace AI assistant that creates, edits and deletes project documents from natural-language chats and generates images on explicit user request after approval.

## Scope

The group covers backend `ai` endpoints, the `AiProvider` abstraction and ProxyAPI adapter, the seeded database model catalogue with text and image models and per-chat selection, system prompts, tool-driven document operations, explicit-request image generation with approval and S3 storage through `DocumentImage`, chat persistence, the workspace AI chat panel in `widgets/project-shell` including header model settings and image confirmations, streaming client behavior and localized Russian and English strings.

AI document operations follow [Project documents](../documents/documents). Sharing chats between project members, chat renaming in the UI, uploading image files as generation input, image editing with reference images, model management UI beyond selecting seeded text and image models, provider management UI and usage limits are out of scope.

## Specifications

- [AI workspace chats](./ai-chats)
