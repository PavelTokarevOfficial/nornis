# AI workspace chats

Status: Implemented

## Problem and goal

Authors need to turn a short natural-language idea into a complete set of project documents: a fictional world, its characters and places, and a story placed in the plot. They also need to edit or remove existing documents without leaving the workspace. The feature provides a workspace-level AI chat panel available on every project page. The assistant executes document operations immediately through tools, streams its reasoning, progress and tool steps back to the browser, keeps personal chat history per project and user, and is aware of the currently open document.

## Scope

The feature applies to backend `ai` module with its `AiProvider` abstraction, ProxyAPI adapter, prompts, tool orchestration and `DocumentsService` delegation; Prisma enum `AiMessageRole` and models `AiModel`, `AiChat` and `AiMessage`; idempotent model seeding in `src/prisma/seed-models.ts`; environment variables `PROXYAPI_BASE_URL`, `PROXYAPI_API_KEY` and `AI_MODEL`; frontend `widgets/project-shell` API, model and UI for the AI panel including the model selector, `shared/api` NDJSON streaming, `shared/ui/markdown` and `shared/lib` Markdown rendering, entity document draft flush and tree reload integration, `ProjectPageLayout` mounting and localized Russian and English strings.

Document rules, mandatory dates, virtual built-in section storage and system-section protection are defined in [Project documents](../documents/documents). Character and story entities are not implemented as separate models; characters and plots are represented by project documents. Chat sharing, chat renaming in the UI, AI image uploads, provider selection or model management UI, token and usage limits are out of scope.

## Requirements

- The AI panel MUST be available on every project page for the project owner and members with `EDIT` permission. It MUST be hidden for `READ` members and public non-members, and they MUST NOT trigger AI API requests from the UI.
- All AI endpoints MUST require authentication, project edit access and personal chat ownership. `READ` members and public non-members MUST receive `403 edit_forbidden`.
- Users MUST see only their own chats in a project. Chats MUST be scoped by project and user; accessing or deleting another user's chat MUST return `404 ai_chat_not_found`.
- Users with edit access MUST be able to list available AI models and choose a model per chat. The selected `modelId` MUST be stored on `AiChat`, returned in chat summaries and details, and applied to subsequent messages without rewriting existing history.
- `GET /api/projects/:slug/ai/models` MUST return the database model catalog ordered by `id` ascending, each item containing `id`, `name`, `key` and a computed `isDefault` flag. `isDefault` MUST be true for the model whose `key` equals the configured default model key.
- Creating a chat without `modelId` MUST attach the model matching the configured default key when it exists. Creating or updating a chat with an unknown `modelId` MUST return `404 ai_model_not_found`; invalid model ids MUST return `400 validation_failed`.
- The idempotent seeder MUST create missing model rows and skip existing rows with the same unique `key` without modifying them. It MUST seed the current model «DeepSeek V4.1 Flash 1214» (`deepseek/deepseek-v4.1-flash-1214`) and the cheaper model «DeepSeek V4 Flash» (`deepseek/deepseek-v4-flash`).
- Users MUST be able to open and close the panel, view their chats in a list, create chats, open a chat, return from a chat to the list, send messages and delete their own chats with explicit confirmation. Deleting a chat MUST delete its messages and MUST NOT touch project documents.
- The panel MUST show the currently open document context. The frontend MUST send the active document or built-in virtual section id as `currentDocumentId` with each message, including when no document is open as `null`.
- Pending document edits MUST be flushed before sending a message so that the assistant edits saved content.
- A chat MUST have an empty title on creation unless a title is supplied. The title MUST be derived from the first user message: trimmed, whitespace collapsed, at most 120 characters with `…` when truncated.
- The backend MUST own provider credentials, system prompts and orchestration. The frontend MUST NOT call ProxyAPI directly.
- The AI provider MUST be ProxyAPI over the OpenAI-compatible `POST {PROXYAPI_BASE_URL}/chat/completions` streaming endpoint. The default base URL MUST be `https://api.proxyapi.ru/v1`. The `model` field sent to ProxyAPI MUST be the `key` of the `AiModel` selected for the chat. If the chat has no selected model or its model row is missing, the backend MUST fall back to the `AiModel` row whose `key` matches `AI_MODEL` (default `deepseek/deepseek-v4.1-flash-1214`). If no matching model row exists, sending MUST return `503 ai_model_not_configured`.
- When `PROXYAPI_API_KEY` is empty or missing, the backend MUST start normally, chat CRUD MUST work and sending a message MUST return `503 ai_not_configured`.
- The assistant MUST have tools `list_documents`, `get_document`, `create_document`, `update_document` and `delete_document`. Every document operation MUST delegate to `DocumentsService` and follow the same project access, date and system-section rules as user editing.
- `delete_document` MUST execute immediately when requested by the assistant and appear as a visible tool step. The system prompt MUST instruct the assistant to delete only on explicit user request.
- A single high-level world or story prompt MUST be completable in one turn using multiple tool calls and rounds. The system prompt MUST instruct the assistant to create the needed world documents under `ENVIRONMENT`, plot documents under `PLOT`, fill them with substantive Markdown, create stories with mandatory dates and reply concisely in the user's language.
- Message exchange MUST stream as newline-delimited JSON (`application/x-ndjson`). The stream MUST deliver user messages, title updates, assistant reasoning deltas, assistant text deltas, tool step starts and completions, the persisted assistant message and errors.
- Assistant reasoning MUST be received separately from assistant text, streamed to the client and persisted on the assistant message. Saved reasoning MUST NOT be sent back to the provider as model input.
- Messages, assistant reasoning and tool steps MUST be persisted in PostgreSQL as they complete. A failed stream MUST preserve the persisted user message and any non-empty partial assistant content, reasoning or steps.
- The UI MUST render user and assistant messages, live streaming text, a collapsible assistant reasoning block, trace-style tool steps with `running`, `done` and `error` states, localized tool labels and errors, and links to created or updated documents. The reasoning block MUST auto-open while reasoning streams and be collapsed by default for completed messages; tool step document links MUST NOT use underlined link styling.
- Assistant message text and live streamed assistant text MUST be rendered as Markdown, supporting headings, emphasis, lists, code spans and blocks, blockquotes, tables and links. User messages MUST remain plain text preserving newlines. Markdown rendering MUST NOT execute raw HTML, MUST NOT render unsafe link protocols as links, and MUST open external links in a new tab with `noopener noreferrer nofollow`.
- When a mutating tool completes, the frontend MUST refresh the project document tree. Updating the active document MUST reload its content; deleting the active document or its ancestor MUST navigate to the project page.
- Sending MUST support stopping generation. Stopping MUST abort the client request and the upstream provider request through the closed server response.
- All interface text, tool labels, error messages and validation messages MUST exist in both Russian and English.
- Automated tests MUST NOT call the real ProxyAPI. Backend tests MUST override the `AI_PROVIDER` injection token with a fake provider.

## User scenarios

### Create a world and story from one prompt

1. The owner opens a project page and clicks the fixed AI assistant button at the bottom right.
2. The panel opens, loads the user's chats and available models, and shows the chat list.
3. The user clicks the new chat action; the frontend creates a chat with the default model and opens its empty chat state.
4. The user enters a prompt such as «нужно сделать историю про мальчика, который живёт на пустынной планете, работает в мастерской и чинит спидеры» and submits it.
5. The message is sent with the active document id, if any. The chat title updates from the first message and appears in the chat header and in the chat list after returning to it.
6. The assistant's reasoning streams into an auto-opened collapsible block, and each tool call appears in the trace feed as running and then done or error.
7. The assistant creates a world timeline, planet, locations, factions, characters and items under `ENVIRONMENT`, and a dated `STORY` with events or notes under `PLOT`, filling documents with Markdown content.
8. The document tree refreshes after mutating tool steps. Created documents are clickable in the tool steps.
9. The assistant streams a concise Markdown summary rendered with formatted headings, emphasis, lists or code, and the final assistant message is persisted with its reasoning and tool steps; the reasoning block collapses by default.

### Edit and delete documents from the panel

1. The user opens a document page and opens the AI panel. The context bar shows the current document.
2. The user asks to improve or rewrite the open document. The frontend flushes pending editor changes and sends `currentDocumentId`.
3. The assistant reads the document, updates its content and the tree refreshes. If the updated document is open, the page reloads its saved content.
4. The user asks to delete a story or document. The assistant calls `delete_document`; the deletion executes immediately, the tool step shows the deleted document and the tree refreshes.
5. If the active document or its ancestor was deleted, the browser navigates to the project page.
6. The user can focus the editor and ask for another change to the refreshed document.

### Choose a cheaper model

1. The user opens a chat from the list. The composer shows the model selector with the chat's selected model, defaulting to the model marked `isDefault` when the chat has no model.
2. The user opens the selector and chooses the cheaper model «DeepSeek V4 Flash».
3. The frontend persists the choice with `PATCH /api/projects/:slug/ai/chats/:chatId` and updates the chat state; the selector shows the new model and keeps it after reopening the chat.
4. The next message is sent to ProxyAPI with `deepseek/deepseek-v4-flash`; existing messages and tool steps remain unchanged.
5. While a response is streaming or the model update is in flight, the selector is disabled; a failed model update shows a localized error and keeps the previous selection.

### Manage personal chats

1. The user opens the panel and sees the chat list with only their own chats sorted by update time descending.
2. The user clicks the new chat action; a chat is created and opens with an empty chat state. Previous chats remain available in the list after going back.
3. The user clicks the back button in the chat header to return to the list and clicks another chat; only its messages load. The back button and chat list actions are disabled while a response is streaming.
4. The user clicks the delete action on a chat row and sees a confirmation dialog with the chat title.
5. Confirming deletes the chat, updates the list and keeps the panel on the chat list. If the deleted chat was active, the active chat state is cleared. Project documents remain unchanged.

### Read-only and errors

1. A `READ` member or public non-member opens a project page. The AI toggle is absent and no AI endpoints are requested.
2. A direct AI request from a read-only user returns `403 edit_forbidden`.
3. Sending without a configured API key returns `503 ai_not_configured`; the UI shows the localized configuration error and restores the unsent draft.
4. If the provider is unavailable or returns an error, the user message remains in history, the error event is shown and the draft is not duplicated.
5. If a tool call fails, the step shows an error and the assistant can correct the arguments in the same stream.
6. If the chat was deleted elsewhere, opening it removes it from the list, clears the active chat, returns to the chat list and shows a localized error.

## Business logic

### Access and chat ownership

- Every AI route resolves the project through `DocumentsService.getEditableProjectContext`. Inaccessible private projects return `project_not_found`; accessible projects without edit rights return `edit_forbidden`.
- Chats are queried by `projectId` and `userId` from the authenticated user. Another user's chat in the same project and a chat from another project both return `ai_chat_not_found` to avoid revealing existence.
- The frontend computes AI availability from the project detail: `isOwner` or `myPermission === 'EDIT'`. The panel is not mounted for other users.
- The active chat is always owned by the signed-in user; chat deletion removes the chat and its messages by cascade.

Access decision:

```mermaid
flowchart TD
    Request(["AI chat API request"]) --> Auth{"Bearer token valid?"}
    Auth -- No --> Unauthorized["401 authentication error"]
    Auth -- Yes --> Project{"Project exists and accessible?"}
    Project -- No --> ProjectNotFound["404 project_not_found"]
    Project -- Yes --> Edit{"Owner or member with EDIT?"}
    Edit -- No --> Forbidden["403 edit_forbidden"]
    Edit -- Yes --> Chat{"Chat belongs to project and user?"}
    Chat -- No --> ChatNotFound["404 ai_chat_not_found"]
    Chat -- Yes --> Allowed["Allow chat operation or message stream"]
```

### Chat, model and message lifecycle

- `GET /api/projects/:slug/ai/models` returns all `AiModel` rows ordered by `id` ascending. Models are a shared catalog, not scoped to a user or project; access follows the same project edit check as other AI endpoints. The response maps each row to `id`, `name`, `key` and `isDefault` computed from the active default model key.
- `GET /api/projects/:slug/ai/chats` returns the user's chats for the project ordered by `updatedAt` descending, each with `modelId`.
- `POST /api/projects/:slug/ai/chats` creates a chat with an optional trimmed title of at most 120 characters and an optional `modelId`. The default title is an empty string. Without `modelId`, the backend resolves the model matching the configured default key and stores its id, or `null` when that model row does not exist.
- `PATCH /api/projects/:slug/ai/chats/:chatId` requires `modelId`, validates that the shared `AiModel` row exists, and updates the chat's model. It returns the updated `AiChatSummary`. Unknown model ids return `404 ai_model_not_found`.
- The model is resolved when a message is sent: the chat's `modelId` is looked up first; when it is `null` or the row is missing, the backend looks up the row matching `AI_MODEL` or `DEFAULT_AI_MODEL`. The resolved row's `key` is sent as the provider `model`. A chat model change affects only subsequent messages.
- `GET /api/projects/:slug/ai/chats/:chatId` returns the chat and its messages ordered by `id` ascending.
- `DELETE /api/projects/:slug/ai/chats/:chatId` deletes the chat and its messages and returns `204`.
- Sending a message trims `content`, rejects empty content and rejects content longer than 20,000 characters before any stream starts.
- If the chat title is empty, the first message sets it to the normalized message text truncated to 120 characters with a trailing `…`. A `chat_updated` event is emitted only when the title changed.
- The user message is persisted before the provider stream starts. It is emitted to the client as `user_message` so it remains in history even when the provider later fails.
- Assistant messages store the accumulated text, accumulated reasoning and the completed tool steps as JSON. Empty assistant messages with no tool steps are not persisted, even when reasoning is present.
- Provider history sent to the model consists of the current system prompt, prior persisted user messages, prior assistant messages with a `[Tool activity]` summary of their tool steps, and the current user message. Persisted assistant reasoning is returned by the API but is not sent back to the provider.
- The system prompt is rebuilt for each send with the project title and description, all project document summaries, and the currently open document metadata and content truncated to 8,000 characters. When no document is open or `currentDocumentId` does not resolve in the project, the prompt states that no document is currently open.

### Provider orchestration and tool loop

- `ProxyApiProvider` sends `model`, `messages`, `tools`, `tool_choice: "auto"` and `stream: true` to `/chat/completions` with the bearer API key. It parses SSE `data:` lines, ignores comments and empty lines, emits `delta.reasoning_content` (falling back to `delta.reasoning`) as separate reasoning chunks, accumulates streamed content and tool-call argument deltas, and stops at `[DONE]` or the end of the stream.
- The service performs at most 40 provider rounds per message. Each round streams reasoning and content deltas to the client. When a round finishes with tool calls, the service appends the assistant tool-call message, executes the calls in index order, appends each tool result and starts the next round. When a round finishes without tool calls, the response is complete. Reasoning from separate rounds is joined in the persisted message with a blank line.
- A call without a provider tool-call id receives a generated `call_<uuid>` id.
- Exceeding the round limit produces an `ai_tool_limit` error event and persists completed steps and any partial text.
- Provider HTTP failures, invalid stream events and stream `error` payloads map to `ai_provider_error`. Network failures map to `ai_provider_unavailable`. Upstream details are not sent to the client.
- Unexpected failures map to `ai_provider_error`. If the client disconnects, the server aborts the upstream request and saves any partial assistant content or completed steps without emitting further events.

Prompt processing and tool loop:

```mermaid
sequenceDiagram
    actor User
    participant Panel as AI chat panel
    participant API as Backend ai
    participant DB as PostgreSQL
    participant Docs as DocumentsService
    participant Proxy as ProxyAPI

    User->>Panel: Submit prompt
    Panel->>Panel: Flush active document draft
    Panel->>API: POST /projects/:slug/ai/chats/:chatId/messages
    API->>DB: Validate edit access, chat ownership, provider key and resolve chat or default AiModel
    API->>Docs: Load current document list and open document
    API->>DB: Save user message and derive chat title
    API-->>Panel: chat_updated and user_message
    loop Up to 40 tool rounds
        API->>Proxy: POST /v1/chat/completions stream with tools and resolved model.key
        Proxy-->>API: Reasoning, content and tool-call deltas
        API-->>Panel: reasoning_delta and assistant_delta
        alt Tool calls requested
            loop Each tool call
                API-->>Panel: tool_start
                API->>Docs: Execute document operation
                Docs-->>API: Result or document error
                API-->>Panel: tool_end
            end
        else No tool calls
            Note over API: Response complete
        end
    end
    API->>DB: Save assistant message, reasoning and steps
    API-->>Panel: assistant_message
    Panel->>Panel: Refresh document tree and active document
```

### Model selection and provider key resolution

```mermaid
flowchart LR
    Catalog["GET /projects/:slug/ai/models"] --> Selector["Composer model selector"]
    Selector -->|"User chooses model"| Patch["PATCH /projects/:slug/ai/chats/:chatId modelId"]
    Patch --> Chat["AiChat.modelId persisted"]
    Chat --> Send["POST /projects/:slug/ai/chats/:chatId/messages"]
    Send --> Resolve{"chat.modelId row exists?"}
    Resolve -- Yes --> Key["Use selected AiModel.key"]
    Resolve -- "No or null" --> Default["Resolve AiModel by AI_MODEL or default key"]
    Default --> Key
    Key --> Proxy["ProxyAPI request model = key"]
```

### Document tools

- `list_documents` accepts an empty object and returns all project document summaries to the model. Its persisted result contains the document count.
- `get_document` requires `documentId` accepting a positive document id or a built-in section virtual id (`-1` `PROJECT_DESCRIPTION`, `-2` `ENVIRONMENT`, `-3` `PLOT`), returns the full document or virtual section with content to the model and stores `documentId` and `title` in the step result.
- `create_document` requires `title` and exactly one target: positive `parentId` of an existing document or `sectionKey` (`PROJECT_DESCRIPTION`, `ENVIRONMENT`, `PLOT`) for a top-level document in a built-in section; `type` defaults to `NOTE` and any selectable non-`SECTION` type is allowed under any document or section, with Markdown `content`, `startDate` and `endDate`. The service creates the document through `DocumentsService`, then saves `content` when provided. The persisted result contains `documentId` and `title`.
- `update_document` requires `documentId` (positive document id or negative built-in section id) and accepts partial `title`, `content`, `type`, `startDate` and `endDate`. Built-in sections accept content-only updates. The persisted result contains `documentId` and `title`.
- `delete_document` requires a nonzero `documentId` (positive document id or built-in section virtual id), loads the document to capture its title, then deletes it immediately through `DocumentsService`; built-in section deletion returns `document_system_protected`. The persisted result contains `documentId` and `title`.
- Tool arguments are validated with strict Zod schemas. Unknown arguments, invalid ids, missing titles and invalid dates produce a tool error step with `validation_failed`. An unknown tool name produces `unknown_tool`.
- Document errors from `DocumentsService` become tool error steps with their API codes, including `document_not_found`, `document_parent_not_found`, `document_parent_required`, `document_parent_invalid`, `document_system_protected`, `document_type_not_allowed`, `document_dates_invalid`, `edit_forbidden` and `validation_failed`. Unexpected failures become `internal_error`.
- Each tool start and completion emits a step with id, name, status, summarized input and result or error. Summarized input includes `documentId`, `parentId`, `sectionKey`, `title`, `type`, `startDate` and `endDate` when present. Step text and content are not persisted in the step input.
- Tool errors are returned to the model as JSON tool messages so it can correct arguments and retry within the same response.

### Streaming protocol

- `POST /api/projects/:slug/ai/chats/:chatId/messages` responds with HTTP `200`, `Content-Type: application/x-ndjson; charset=utf-8`, `Cache-Control: no-cache, no-transform` and `X-Accel-Buffering: no`. Each event is one JSON object followed by a newline.
- Events are `chat_updated`, `user_message`, `reasoning_delta`, `assistant_delta`, `tool_start`, `tool_end`, `assistant_message` and `error`.
- `chat_updated` is emitted first only when the first message set the title. `user_message` follows. Reasoning deltas, text deltas and tool steps follow as provider rounds run. `assistant_message` is emitted after saving a non-empty assistant message with its reasoning. An `error` event is emitted after the final message when a stream failure or empty response occurred.
- Errors detected before streaming starts use the regular API error envelope and HTTP status: authentication, project access, edit permission, missing chat, validation, missing provider configuration and missing or invalid model configuration.

### Frontend panel and document synchronization

- `ProjectPageLayout` mounts the AI panel for the loaded project through the `ProjectShell` side-panel slot. The panel renders a fixed bottom-right toggle button when closed. When open, the panel is a sticky side column beside the page content, full width on narrow screens and `28rem` wide on larger screens, and it MUST NOT overlay the content. Opening and closing animates the panel width so the page content column smoothly shrinks and expands; the animation is disabled when the user prefers reduced motion. The closed panel has zero width, is hidden from assistive technology and is inert.
- The panel has a chat-list view and an open-chat view. It opens on the chat list by default. The list header shows the assistant title and close action; the list body shows a localized new chat action, loading, list error with retry and empty list states, and chat rows with the title and a delete action. Clicking a row opens that chat; creating a chat opens its empty conversation. The open-chat header shows a back action, the chat title and close action; back returns to the list without auto-opening another chat. The current document context bar appears only in the open-chat view when a document route is active and shows the localized document title from the document tree store or `#<id>`.

Chat panel view transitions:

```mermaid
flowchart TD
    Open(["Open AI panel"]) --> List["Chat list: new chat and delete actions, chat rows"]
    List -->|"Click a chat row"| Load["Load chat messages"]
    Load --> Chat["Open chat: back, title, messages, composer"]
    List -->|"Click new chat"| Create["Create chat"]
    Create --> Chat
    Chat -->|"Click back"| List
    List -->|"Click delete"| Confirm["Delete confirmation dialog"]
    Confirm -->|"Confirm or cancel"| List
```

- The message area shows loading, error with retry, empty state and message scroller. User messages are aligned right and keep their text as plain text with preserved newlines; assistant messages are aligned left and show a collapsible reasoning block and trace-style tool steps above the text. The reasoning block auto-opens while reasoning is streaming and completed messages show it collapsed by default. Streaming state shows active reasoning and current tool steps, streamed text or a working indicator. `Escape` closes the panel unless the chat delete dialog is open.
- Assistant message content and streamed assistant text render through the shared `MarkdownContent` component using `renderMarkdown` from `shared/lib`. Rendering uses `markdown-it` with raw HTML disabled, linkify and line breaks enabled, safe link validation and external-link `target="_blank"` and `rel="noopener noreferrer nofollow"`. Markdown typography uses semantic theme tokens without shadows.
- The composer has a textarea, send and stop actions, and is disabled while sending. `Enter` sends and `Shift+Enter` inserts a newline; IME composition does not send. The send action is disabled for empty drafts. No visible keyboard-shortcut hint is rendered under the composer.
- Below the textarea the composer shows a localized model selector loaded from `GET /api/projects/:slug/ai/models`. It displays the active chat's model, falling back to the model marked `isDefault` or the first available model. Changing the selection persists it through `PATCH /api/projects/:slug/ai/chats/:chatId`; the selector is disabled while sending or updating, and shows localized loading, retryable load error or empty states.
- Opening the panel loads chats and models once for the current project and displays the chat list without auto-opening a chat. Selecting a chat loads only its messages; the back action returns to the list. Chat creation, deletion, chat switching and model selection are disabled while a response is streaming. Closing the panel preserves loaded state, and switching the project slug resets the state to the chat list and reloads chats and models if the panel is open.
- Sending with no active chat creates one first. If creating the chat or sending fails before a `user_message` event is received, the draft is restored and a localized error is shown. Starting a send flushes the active document draft through the document entity registry.
- On a successful `tool_end` for `create_document`, `update_document` or `delete_document`, the model forces a refresh of the document tree store. Updating the active document triggers a document reload. If deletion leaves no tree summary for the active document id, the model navigates to the project page. Failure to refresh the tree is logged and does not break the stream.
- Tool steps render as trace lines with status icons and localized running, done and error labels using result or input title. Completed create and update steps with a result document id link to the localized document route without underlined link styling. Error steps show a localized message for known document error codes or a generic tool error.
- API and stream errors are mapped to localized messages for network failures, forbidden edit, missing project, missing chat, missing model, model not configured, missing provider configuration, unavailable provider, provider error, tool limit, empty response, validation failure and stream failure. Model loading and model update failures have separate localized fallback messages.

## API contracts

The base path is `/api`. All endpoints require bearer authentication, project access and owner or `EDIT` membership. `:chatId` is an integer path parameter.

| Method | Path | Access | Request | Success |
| --- | --- | --- | --- | --- |
| `GET` | `/api/projects/:slug/ai/models` | Project edit | None | `200` with `AiModel[]` ordered by `id` ascending |
| `GET` | `/api/projects/:slug/ai/chats` | Project edit | None | `200` with `AiChatSummary[]` |
| `POST` | `/api/projects/:slug/ai/chats` | Project edit | `{ "title"?: string, "modelId"?: integer }` | `201` with `AiChatSummary` |
| `PATCH` | `/api/projects/:slug/ai/chats/:chatId` | Project edit and chat owner | `{ "modelId": integer }` | `200` with `AiChatSummary` |
| `GET` | `/api/projects/:slug/ai/chats/:chatId` | Project edit and chat owner | None | `200` with `AiChatDetail` |
| `DELETE` | `/api/projects/:slug/ai/chats/:chatId` | Project edit and chat owner | None | `204` with an empty body |
| `POST` | `/api/projects/:slug/ai/chats/:chatId/messages` | Project edit and chat owner | `{ "content": string, "currentDocumentId"?: integer \| null }` | `200` with an NDJSON event stream |

### Error responses

| Status | `errorCode` | When |
| --- | --- | --- |
| `400` | `validation_failed` | Chat title, model id, message content, document id or unknown fields fail validation; message content is blank or longer than 20,000 characters; model id is not a positive integer or a chat update omits it |
| `401` | Shared auth errors | Missing, invalid or expired bearer credentials |
| `403` | `edit_forbidden` | Project is accessible but the requester is not the owner or an `EDIT` member |
| `404` | `project_not_found` | Project does not exist or is private without access |
| `404` | `ai_chat_not_found` | Chat does not exist, belongs to another project or belongs to another user |
| `404` | `ai_model_not_found` | `modelId` does not match any `AiModel` row when creating or updating a chat |
| `503` | `ai_not_configured` | `PROXYAPI_API_KEY` is empty or missing when sending a message |
| `503` | `ai_model_not_configured` | Neither the chat model nor the default `AI_MODEL` key resolves to an `AiModel` row when sending a message |

### Stream errors

Errors that occur while streaming are delivered as `{ "type": "error", "error": { "code": string, "message": string } }` after the HTTP status has been sent.

| `error.code` | When |
| --- | --- |
| `ai_provider_unavailable` | Network failure reaching ProxyAPI |
| `ai_provider_error` | ProxyAPI HTTP error, invalid provider stream or unexpected stream failure |
| `ai_tool_limit` | Assistant did not finish within 40 tool rounds |
| `ai_empty_response` | Assistant produced no text and no tool steps |

### Tool errors

Tool failures are recorded on the assistant message step and returned to the model; they do not terminate the HTTP stream.

| `error.code` | When |
| --- | --- |
| `validation_failed` | Tool arguments are invalid JSON or fail tool schema validation |
| `unknown_tool` | Assistant requested an unknown tool name |
| `document_not_found` | Target document does not exist in the project |
| `document_parent_not_found` | Parent document does not exist in the project |
| `document_parent_required` | Create call has no valid parent |
| `document_parent_invalid` | Create call provides both `parentId` and `sectionKey` |
| `document_system_protected` | Tool attempted metadata or deletion change on a built-in section |
| `document_type_not_allowed` | `SECTION` was requested or a built-in section was targeted for deletion |
| `document_dates_invalid` | Story or event dates are missing, invalid or inverted, or dates were supplied for another type |
| `edit_forbidden` | Requester lost edit access during the operation |
| `internal_error` | Unexpected backend error during tool execution |

## Data formats

### Enums

- `AiMessageRole`: `USER` or `ASSISTANT`.

### Database models

`AiModel`:

| Field | Type | Rules |
| --- | --- | --- |
| `id` | integer | Primary key, auto-incremented |
| `name` | string | Display name shown in the model selector |
| `key` | string | Unique provider model key passed as `model` to ProxyAPI |
| `chats` | relation | `AiChat[]` |

`AiChat`:

| Field | Type | Rules |
| --- | --- | --- |
| `id` | integer | Primary key, auto-incremented |
| `projectId` | integer | Foreign key to `Project.id`, cascade delete |
| `userId` | integer | Foreign key to `User.id`, cascade delete |
| `modelId` | integer or `null` | Foreign key to `AiModel.id`, `SET NULL` on delete; optional selected model |
| `title` | string | Default empty string; API maximum 120 characters |
| `createdAt` | timestamp | Creation time |
| `updatedAt` | timestamp | Update time |
| `messages` | relation | `AiMessage[]` |

`AiChat` has indexes on `(projectId, userId)`, `userId` and `modelId`.

`AiMessage`:

| Field | Type | Rules |
| --- | --- | --- |
| `id` | integer | Primary key, auto-incremented |
| `chatId` | integer | Foreign key to `AiChat.id`, cascade delete |
| `role` | enum | `AiMessageRole` |
| `content` | string | Default empty string |
| `reasoning` | string | Default empty string; persisted assistant reasoning, never sent back to the model |
| `steps` | JSON or `null` | Persisted tool steps; invalid entries are ignored on read |
| `createdAt` | timestamp | Creation time |

`AiMessage` has an index on `chatId`.

### API objects

`AiChatSummary`:

```json
{
  "id": 11,
  "projectId": 10,
  "modelId": 2,
  "title": "Создай пустынный мир",
  "createdAt": "2026-01-01T10:00:00.000Z",
  "updatedAt": "2026-01-03T10:00:00.000Z"
}
```

`AiModel`:

```json
{
  "id": 2,
  "name": "DeepSeek V4 Flash",
  "key": "deepseek/deepseek-v4-flash",
  "isDefault": false
}
```

`AiChatDetail` extends `AiChatSummary` with `messages: AiMessage[]`. `AiMessage` contains `id`, `chatId`, `role`, `content`, `reasoning`, `steps` and `createdAt`. `steps` is an array of `AiToolStep`.

`AiToolStep`:

```json
{
  "id": "call_1",
  "name": "create_document",
  "status": "done",
  "input": { "sectionKey": "ENVIRONMENT", "title": "Пустынный мир", "type": "PLANET" },
  "result": { "documentId": 20, "title": "Пустынный мир" }
}
```

`status` is `running`, `done` or `error`. Error steps contain `error: { "code": string, "message": string }` instead of `result`. `input` contains only summarized fields and never full document content.

### Request validation

- Create chat: `title` is optional, trimmed and at most 120 characters; `modelId` is optional positive integer. Update chat: `modelId` is a required positive integer. Unknown fields are rejected.
- Send message: `content` is required, trimmed, non-empty and at most 20,000 characters; `currentDocumentId` is optional signed integer accepting a positive document id or built-in section virtual id (`-1`, `-2`, `-3`), or `null`; unknown fields are rejected.
- Tool schemas are strict; `create_document` requires exactly one of positive `parentId` or `sectionKey`; document ids accept non-zero signed integers; document titles in create calls are trimmed, non-empty and at most 200 characters; content is at most 1,000,000 characters; dates match `YYYY-MM-DD`.

### Environment configuration

| Variable | Rules |
| --- | --- |
| `PROXYAPI_BASE_URL` | Optional URL, default `https://api.proxyapi.ru/v1` |
| `PROXYAPI_API_KEY` | Optional; empty or missing disables message sending with `ai_not_configured` |
| `AI_MODEL` | Optional default model key; defaults to `deepseek/deepseek-v4.1-flash-1214`. Used to choose the default `AiModel` and compute `isDefault`; must match a row in `AiModel` for fallback sending to work. |

## Acceptance criteria

- Owner and `EDIT` members see the AI toggle on project pages; `READ` members and public non-members do not and receive `403 edit_forbidden` from all AI endpoints.
- The seeder creates the current and cheaper models idempotently, and owners and `EDIT` members can list them, select a model per chat with persisted selection, and send subsequent messages with that model's key; unknown model ids return `404 ai_model_not_found` and missing effective model configuration returns `503 ai_model_not_configured`.
- Users can create, list, open and delete only their own chats; the panel shows the chat list first, opens a chat on click or creation, returns to the list with the back button, and deletion removes the chat and messages without changing project documents.
- Sending the first message derives the chat title from the normalized prompt and emits `chat_updated`; subsequent messages reuse the title.
- Prompts stream NDJSON events in the documented order, including separate reasoning deltas, and persist user and assistant messages with reasoning and tool steps.
- Assistant reasoning is shown in an auto-opened collapsible block while streaming and collapsed by default for completed messages; tool steps render as trace lines with status icons and non-underlined document links.
- Assistant replies and streamed assistant text render Markdown headings, emphasis, lists, code, blockquotes, tables and safe links without executing raw HTML; user messages remain plain text.
- Tool calls execute document operations through `DocumentsService`, enforce required dates and system-section protection, allow any selectable non-`SECTION` type under any document or built-in section, and appear as localized tool steps in the UI.
- A world-and-story prompt can create and fill multiple documents in one turn, including a dated story under `PLOT`, within the 40-round tool limit.
- The current document is sent with messages and pending editor edits are flushed before sending; updated active documents reload and deleted active documents navigate to the project page.
- The open AI panel sits beside the page content without covering it and animates its width while the page content column adjusts; narrow screens use the full panel width and reduced-motion users get no width transition.
- Missing `PROXYAPI_API_KEY` returns `503 ai_not_configured`; provider failures preserve the user message and emit a sanitized error event.
- Stopping generation aborts the client and upstream requests and preserves any partial assistant content or steps.
- Backend unit and e2e tests and frontend component and API tests cover model seeding, model listing and selection, provider key resolution, streaming, tool steps, chat ownership, permissions, errors, draft flush and document synchronization without calling the real ProxyAPI. The composer renders no shortcut hint text.
