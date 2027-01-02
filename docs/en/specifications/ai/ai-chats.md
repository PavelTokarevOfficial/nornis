# AI workspace chats

Status: Implemented

## Problem and goal

Authors need to turn a short natural-language idea into a complete set of project documents: a fictional world, its characters and places, and a story placed in the plot. They also need to edit or remove existing documents without leaving the workspace and, when they explicitly ask, generate an illustration with an AI image model and place it in a document after approving the paid request. The feature provides a workspace-level AI chat panel available on every project page. The assistant executes document operations immediately through tools, streams its reasoning, progress and tool steps back to the browser, keeps personal chat history per project and user, and is aware of the currently open document.

## Scope

The feature applies to backend `ai` module with its `AiProvider` abstraction, ProxyAPI adapter, prompts, tool and image-generation orchestration and `DocumentsService` delegation; Prisma enums `AiMessageRole`, `AiModelType` and `AiImageGenerationStatus` and models `AiModel`, `AiChat`, `AiMessage` and `AiImageGeneration`; idempotent model seeding in `src/prisma/seed-models.ts`; environment variables `PROXYAPI_BASE_URL`, `PROXYAPI_API_KEY`, `AI_MODEL` and `AI_IMAGE_MODEL`; frontend `widgets/project-shell` API, model and UI for the AI panel including header model settings, image approval controls, `shared/api` NDJSON streaming, `shared/ui/markdown` and `shared/lib` Markdown rendering, `shared/ui/item` confirmation, entity document draft flush and tree reload integration, `ProjectPageLayout` mounting and localized Russian and English strings.

Document rules, mandatory dates, virtual built-in section storage and system-section protection are defined in [Project documents](../documents/documents). Character and story entities are not implemented as separate models; characters and plots are represented by project documents. Chat sharing, chat renaming in the UI, uploading image files as generation input, image editing with reference images, provider selection or model management UI beyond selecting seeded text and image models, token and usage limits are out of scope.

## Requirements

- The AI panel MUST be available on every project page for the project owner and members with `EDIT` permission. It MUST be hidden for `READ` members and public non-members, and they MUST NOT trigger AI API requests from the UI.
- All AI endpoints MUST require authentication, project edit access and personal chat ownership. `READ` members and public non-members MUST receive `403 edit_forbidden`.
- Users MUST see only their own chats in a project. Chats MUST be scoped by project and user; accessing or deleting another user's chat MUST return `404 ai_chat_not_found`.
- Users with edit access MUST be able to list available AI models and choose separate text and image models per chat. The selected `modelId` and `imageModelId` MUST be stored on `AiChat`, returned in chat summaries and details, and applied to subsequent messages and image requests without rewriting existing history.
- `GET /api/projects/:slug/ai/models` MUST return the database model catalog ordered by `id` ascending, each item containing `id`, `name`, `key`, `type`, `description` and a computed `isDefault` flag. `isDefault` MUST be true for the text model whose `key` equals `AI_MODEL` and for the image model whose `key` equals `AI_IMAGE_MODEL`, each compared within its own type.
- Creating a chat without `modelId` MUST attach the `TEXT` model matching the configured default key when it exists; without `imageModelId` it MUST attach the `IMAGE` model matching the configured default image key when it exists. Creating or updating a chat with an unknown `modelId` or `imageModelId` MUST return `404 ai_model_not_found`; a known model of the wrong type MUST return `400 ai_model_type_mismatch`; invalid model ids MUST return `400 validation_failed`. Updating a chat MUST supply at least one of `modelId` or `imageModelId`.
- The idempotent seeder MUST create missing model rows and skip existing rows with the same unique `key` without modifying them. It MUST seed two text models — «DeepSeek V4.1 Flash 1214» (`deepseek/deepseek-v4.1-flash-1214`) and «DeepSeek V4 Flash» (`deepseek/deepseek-v4-flash`) — and the four Qwen image models «Qwen Image 2.1 Turbo» (`qwen/qwen-image-2.1-turbo`), «Qwen Image 2.1 Pro» (`qwen/qwen-image-2.1-pro`), «Qwen Image 3» (`qwen/qwen-image-3`) and «Qwen Image 3 Pro» (`qwen/qwen-image-3-pro`). Each model MUST have a `type` of `TEXT` or `IMAGE` and a `description` stating its purpose, quality trade-offs and ProxyAPI cost.
- Users MUST be able to open and close the panel, view their chats in a list, create chats, open a chat, return from a chat to the list, send messages and delete their own chats with explicit confirmation. Deleting a chat MUST delete its messages and MUST NOT touch project documents.
- The panel MUST show the currently open document context. The frontend MUST send the active document or built-in virtual section id as `currentDocumentId` with each message, including when no document is open as `null`.
- Pending document edits MUST be flushed before sending a message so that the assistant edits saved content.
- A chat MUST have an empty title on creation unless a title is supplied. The title MUST be derived from the first user message: trimmed, whitespace collapsed, at most 120 characters with `…` when truncated.
- The backend MUST own provider credentials, system prompts and orchestration. The frontend MUST NOT call ProxyAPI directly.
- The AI provider MUST be ProxyAPI over the OpenAI-compatible `POST {PROXYAPI_BASE_URL}/chat/completions` streaming endpoint and `POST {PROXYAPI_BASE_URL}/images/generations` for approved images. The default base URL MUST be `https://api.proxyapi.ru/v1`. The `model` field sent for a chat message MUST be the `key` of the chat's selected `TEXT` `AiModel`. If the chat has no selected model or its model row is missing or not `TEXT`, the backend MUST fall back to the `TEXT` `AiModel` row whose `key` matches `AI_MODEL` (default `deepseek/deepseek-v4.1-flash-1214`). If no matching `TEXT` model row exists, sending MUST return `503 ai_model_not_configured`.
- When `PROXYAPI_API_KEY` is empty or missing, the backend MUST start normally, chat CRUD MUST work and sending a message MUST return `503 ai_not_configured`.
- The assistant MUST have tools `list_documents`, `get_document`, `create_document`, `update_document`, `delete_document` and `generate_image`. Every document operation MUST delegate to `DocumentsService` and follow the same project access, date and system-section rules as user editing.
- `delete_document` MUST execute immediately when requested by the assistant and appear as a visible tool step. The system prompt MUST instruct the assistant to delete only on explicit user request.
- The assistant MUST call `generate_image` ONLY when the user explicitly asks to create, draw, illustrate or generate an image. The system prompt MUST forbid automatic image generation as a side effect of document work. Before calling the tool, the assistant MUST read the target document and compose a detailed visual prompt from its content. The tool MUST target a project document and MUST NOT call ProxyAPI or modify the document immediately.
- Calling `generate_image` MUST resolve the `IMAGE` model selected by `chat.imageModelId`, or fall back to the `IMAGE` model whose `key` matches `AI_IMAGE_MODEL` (default `qwen/qwen-image-2.1-turbo`). If no effective image model exists, the tool step MUST fail with `ai_image_model_not_configured`. Calling the tool MUST create a `PENDING` `AiImageGeneration` record linked to the chat, step, target document and effective image model, and MUST persist a `pending` tool step with `generationId`, `documentId`, `title` and `modelName`; the model result MUST state that generation awaits explicit user approval.
- No paid image generation may start until the user explicitly approves the pending request in the chat. Approving MUST atomically claim a `PENDING` request, call ProxyAPI `POST /images/generations` with the effective image model `key`, prompt, `n: 1` and `response_format: "b64_json"`, store the returned image in S3 through `DocumentsService` as a `DocumentImage`, prepend Markdown `![alt](/api/document-images/<id>)` to the target document or built-in section, mark the generation `APPROVED` and update the persisted tool step to `done` with `imageId`, `url` and `modelName`.
- Denying MUST mark the generation `REJECTED` and update the persisted step to `error` with `image_generation_rejected` without calling ProxyAPI or changing the document. Repeating approve or reject on a non-pending request MUST return `409 ai_image_generation_not_pending`.
- Provider or storage failure during approval MUST mark the generation `FAILED` with an error code, update the persisted step to `error`, leave the document and S3 unchanged, and return a sanitized API error without upstream details.
- A single high-level world or story prompt MUST be completable in one turn using multiple tool calls and rounds. The system prompt MUST instruct the assistant to create the needed world documents under `ENVIRONMENT`, plot documents under `PLOT`, fill them with substantive Markdown, create stories with mandatory dates and reply concisely in the user's language.
- Message exchange MUST stream as newline-delimited JSON (`application/x-ndjson`). The stream MUST deliver user messages, title updates, assistant reasoning deltas, assistant text deltas, tool step starts and completions, the persisted assistant message and errors.
- Assistant reasoning MUST be received separately from assistant text, streamed to the client and persisted on the assistant message. Saved reasoning MUST NOT be sent back to the provider as model input.
- Messages, assistant reasoning and tool steps MUST be persisted in PostgreSQL as they complete. A failed stream MUST preserve the persisted user message and any non-empty partial assistant content, reasoning or steps.
- The UI MUST render user and assistant messages, live streaming text, a collapsible assistant reasoning block, trace-style tool steps with `running`, `pending`, `done` and `error` states, localized tool labels and errors, and links to created or updated documents. The reasoning block MUST auto-open while reasoning streams and be collapsed by default for completed messages; tool step document links MUST NOT use underlined link styling.
- Text and image model selection MUST live in an open-chat header settings panel opened by a gear button, not in the composer. The panel MUST show separate localized text-model and image-model selectors, each displaying the selected model's description, with loading, retryable error and empty states.
- A pending `generate_image` step MUST render a native shadcn-vue `Confirmation` pattern built from `Item` with Deny and Approve `Button`s, the target document title, image model name and prompt; it MUST NOT use a custom modal or dialog. Both actions MUST be disabled while a response is streaming or another image action is in flight.
- Approving an image MUST update the persisted message step and refresh the document tree; if the target document is currently open, the document page MUST reload its content. Failure MUST show a localized error and reload the active chat; rejecting MUST update the step without refreshing documents.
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

### Configure text and image models

1. The user opens a chat from the list. The open-chat header shows a back action, the chat title, a gear settings action and a close action; the composer shows no model selector.
2. The user clicks the gear action and sees the model settings panel with separate text-model and image-model selectors, each defaulting to the `isDefault` model of its type when the chat has no saved selection.
3. The user chooses the cheaper text model «DeepSeek V4 Flash» or another Qwen image model such as «Qwen Image 3»; the panel shows the selected model's purpose, quality and cost description.
4. The frontend persists the changed selection with `PATCH /api/projects/:slug/ai/chats/:chatId` using `{ modelId }` or `{ imageModelId }` and updates the chat state; the choice stays after reopening the chat.
5. The next message is sent to ProxyAPI with the selected text model key and subsequent approved images use the selected image model key; existing messages and tool steps remain unchanged.
6. While a response is streaming or the model update is in flight, the selectors are disabled; a failed load or update shows a localized error and keeps the previous selection.

### Generate a character image with explicit approval

1. The user opens a character document and explicitly asks the assistant to create the character image from its description.
2. The assistant reads the document with `get_document`, composes a detailed image prompt, calls `generate_image` for that document and tells the user the request awaits approval. No paid generation has started and the document is unchanged.
3. The tool step shows the awaiting-approval state and a native `Item` confirmation with the target document title, selected image model, prompt and Deny and Approve buttons; no modal dialog opens.
4. The user clicks Approve. The backend claims the pending request, calls ProxyAPI Image API, stores the PNG/JPEG/WebP/GIF in S3, creates `DocumentImage` and prepends Markdown with `/api/document-images/<id>` to the document.
5. The tool step becomes done with the image link, the document tree refreshes and the open document page reloads to show the image at the top.
6. If the user clicks Deny, the request becomes `REJECTED`, the step shows the localized rejection error, no provider call occurs and the document stays unchanged. If generation fails, the request becomes `FAILED`, the step shows a localized error and the document stays unchanged.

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

- `GET /api/projects/:slug/ai/models` returns all `AiModel` rows ordered by `id` ascending. Models are a shared catalog, not scoped to a user or project; access follows the same project edit check as other AI endpoints. The response maps each row to `id`, `name`, `key`, `type`, `description` and `isDefault`, computed per type from `AI_MODEL` for `TEXT` models and `AI_IMAGE_MODEL` for `IMAGE` models.
- `GET /api/projects/:slug/ai/chats` returns the user's chats for the project ordered by `updatedAt` descending, each with `modelId` and `imageModelId`.
- `POST /api/projects/:slug/ai/chats` creates a chat with an optional trimmed title of at most 120 characters and optional `modelId` (`TEXT`) and `imageModelId` (`IMAGE`). The default title is an empty string. Without a selection, the backend resolves the model matching the configured default key for that type and stores its id, or `null` when that model row does not exist or has the wrong type.
- `PATCH /api/projects/:slug/ai/chats/:chatId` requires at least one of `modelId` or `imageModelId`, validates that each shared `AiModel` row exists and matches the expected type, and updates the chat's selection. It returns the updated `AiChatSummary`. Unknown model ids return `404 ai_model_not_found`; wrong types return `400 ai_model_type_mismatch`.
- The text model is resolved when a message is sent: the chat's `modelId` is looked up first; when it is `null`, missing or not `TEXT`, the backend looks up the `TEXT` row matching `AI_MODEL` or `DEFAULT_AI_MODEL`. The resolved row's `key` is sent as the provider chat `model`. A chat model change affects only subsequent messages.
- The image model is resolved when `generate_image` is called and re-checked when the request is approved: the chat's `imageModelId` is used when it references an `IMAGE` row, otherwise the `IMAGE` row matching `AI_IMAGE_MODEL` or `DEFAULT_AI_IMAGE_MODEL` is used. A missing effective image model fails the tool with `ai_image_model_not_configured`, or returns `503 ai_image_model_not_configured` on approval.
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
- `generate_image` never calls ProxyAPI during the chat stream. It creates a `PENDING` generation and returns a `pending` step; when the assistant message is saved, the generation records are linked to that message through `messageId`. The tool result returned to the model states that approval is required and forbids claiming the image exists or adding Markdown links.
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
    API->>DB: Validate edit access, chat ownership, provider key and resolve chat or default TEXT AiModel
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
                API->>Docs: Execute document operation or create pending image generation
                Docs-->>API: Result or document error
                API-->>Panel: tool_end
            end
        else No tool calls
            Note over API: Response complete
        end
    end
    API->>DB: Save assistant message, reasoning and steps; link generations
    API-->>Panel: assistant_message
    Panel->>Panel: Refresh document tree and active document
    Note over Panel,Proxy: generate_image starts paid generation only after separate user approval
```

### Model selection and provider key resolution

```mermaid
flowchart LR
    Catalog["GET /projects/:slug/ai/models"] --> Settings["Gear model settings in chat header"]
    Settings -->|"Choose text model"| PatchText["PATCH /projects/:slug/ai/chats/:chatId modelId"]
    Settings -->|"Choose image model"| PatchImage["PATCH /projects/:slug/ai/chats/:chatId imageModelId"]
    PatchText --> Chat["AiChat.modelId and imageModelId persisted"]
    PatchImage --> Chat
    Chat --> Send["POST /projects/:slug/ai/chats/:chatId/messages"]
    Send --> ResolveText{"chat.modelId is TEXT?"}
    ResolveText -- Yes --> TextKey["Use selected TEXT AiModel.key"]
    ResolveText -- "No, null or wrong type" --> DefaultText["Resolve TEXT AiModel by AI_MODEL"]
    DefaultText --> TextKey
    TextKey --> ProxyChat["ProxyAPI /chat/completions model = key"]
    Chat --> Pending["generate_image creates PENDING request"]
    Pending --> ResolveImage{"chat.imageModelId is IMAGE?"}
    ResolveImage -- Yes --> ImageKey["Use selected IMAGE AiModel.key"]
    ResolveImage -- "No, null or wrong type" --> DefaultImage["Resolve IMAGE AiModel by AI_IMAGE_MODEL"]
    DefaultImage --> ImageKey
    ImageKey --> ProxyImage["ProxyAPI /images/generations model = key after user approval"]
```

### Image generation approval lifecycle

- `POST /api/projects/:slug/ai/chats/:chatId/image-generations/:generationId/approve` requires the same project edit access and chat ownership as other AI routes, loads the generation from that chat, requires `PENDING` status and a configured provider, resolves the image model and atomically claims the row as `PROCESSING`. Concurrent or repeated actions receive `409 ai_image_generation_not_pending`.
- On approval success, ProxyAPI returns `data[0].b64_json`; the decoded bytes are checked for PNG, JPEG, WebP or GIF, size up to 20 MB and supported extension. Generated images use a separate 20 MB limit so detailed 2K PNGs from Qwen models are accepted while user uploads remain limited to 5 MB. `DocumentsService.attachGeneratedImage` stores the object under `projects/<projectId>/documents/<uuid>.<ext>`, inserts `DocumentImage` for a real document or lazily upserted `ProjectSection`, and prepends `![alt](/api/document-images/<id>)` to the target content. If the content save fails, the inserted image row and S3 object are cleaned up.
- After approval, the generation is `APPROVED` with `imageId`, the persisted assistant step is updated to `done` with `generationId`, `documentId`, `title`, `imageId`, `url` and `modelName`, and the endpoint returns `{ generation, message }` where `message` is the updated assistant message or `null` when no message is linked.
- On rejection, the generation becomes `REJECTED` with no image, the assistant step becomes `error` with `image_generation_rejected`, and no document or storage change occurs. Provider errors map to `502 ai_provider_error` or `503 ai_provider_unavailable`; image validation/storage errors keep their API error code; unexpected failures use `500 image_generation_failed`. All failures mark the generation `FAILED` with `errorCode`, update the step to `error` and return sanitized messages.
- Generated image metadata is stored in `DocumentImage`, so it is served by the same authenticated `GET /api/document-images/:imageId` endpoint and deleted with its document subtree. Built-in section images use the section image storage path and are not part of a document subtree.

```mermaid
stateDiagram-v2
    [*] --> PENDING: generate_image tool creates request
    PENDING --> REJECTED: user clicks Deny
    PENDING --> PROCESSING: user clicks Approve (atomic claim)
    PROCESSING --> APPROVED: image stored and inserted
    PROCESSING --> FAILED: provider or storage error
    APPROVED --> [*]
    REJECTED --> [*]
    FAILED --> [*]
```

```mermaid
sequenceDiagram
    actor User
    participant Panel as AI chat panel
    participant API as Backend ai
    participant DB as PostgreSQL
    participant Docs as DocumentsService
    participant Storage as S3 storage
    participant Proxy as ProxyAPI

    User->>Panel: Click Approve on pending image request
    Panel->>API: POST /projects/:slug/ai/chats/:chatId/image-generations/:id/approve
    API->>DB: Verify project edit access, chat ownership and PENDING status
    API->>DB: Claim generation PENDING -> PROCESSING
    API->>Proxy: POST /v1/images/generations with model.key, prompt, n=1, b64_json
    Proxy-->>API: Base64 image
    API->>Docs: attachGeneratedImage(documentId, bytes, alt)
    Docs->>Storage: Upload projects/projectId/documents/uuid.ext
    Docs->>DB: Insert DocumentImage and prepend Markdown link
    API->>DB: Mark generation APPROVED and update assistant step done
    API-->>Panel: generation and updated assistant message
    Panel->>Panel: Update step, refresh document tree and reload active document
```

### Document tools

- `list_documents` accepts an empty object and returns all project document summaries to the model. Its persisted result contains the document count.
- `get_document` requires `documentId` accepting a positive document id or a built-in section virtual id (`-1` `PROJECT_DESCRIPTION`, `-2` `ENVIRONMENT`, `-3` `PLOT`), returns the full document or virtual section with content to the model and stores `documentId` and `title` in the step result.
- `create_document` requires `title` and exactly one target: positive `parentId` of an existing document or `sectionKey` (`PROJECT_DESCRIPTION`, `ENVIRONMENT`, `PLOT`) for a top-level document in a built-in section; `type` defaults to `NOTE` and any selectable non-`SECTION` type is allowed under any document or section, with Markdown `content`, `startDate` and `endDate`. The service creates the document through `DocumentsService`, then saves `content` when provided. The persisted result contains `documentId` and `title`.
- `update_document` requires `documentId` (positive document id or negative built-in section id) and accepts partial `title`, `content`, `type`, `startDate` and `endDate`. Built-in sections accept content-only updates. The persisted result contains `documentId` and `title`.
- `delete_document` requires a nonzero `documentId` (positive document id or built-in section virtual id), loads the document to capture its title, then deletes it immediately through `DocumentsService`; built-in section deletion returns `document_system_protected`. The persisted result contains `documentId` and `title`.
- `generate_image` requires nonzero `documentId`, trimmed non-empty `prompt` up to 4,000 characters and optional trimmed non-empty `alt` up to 300 characters, and forbids unknown arguments. It reads the target document through `DocumentsService`, resolves the chat's effective image model, and stores a `PENDING` generation plus a `pending` step with summarized `documentId`, `prompt`, optional `alt` and result `documentId`, `title`, `generationId`, `modelName`. The tool result returned to the model contains `status: "pending_approval"`, generation and document ids, image model name and instructions to wait for approval; the assistant message is persisted and the generation is linked to it even though the assistant produced no final text after the call. `alt` falls back to the document title and is stripped of Markdown brackets and control whitespace; prompt is not executed until approval.
- Tool arguments are validated with strict Zod schemas. Unknown arguments, invalid ids, missing titles, missing prompts, invalid dates and oversized prompts or alt text produce a tool error step with `validation_failed`. An unknown tool name produces `unknown_tool`.
- Document errors from `DocumentsService` become tool error steps with their API codes, including `document_not_found`, `document_parent_not_found`, `document_parent_required`, `document_parent_invalid`, `document_system_protected`, `document_type_not_allowed`, `document_dates_invalid`, `edit_forbidden` and `validation_failed`. Image model resolution failures become `ai_image_model_not_configured`. Unexpected failures become `internal_error`.
- Each tool start and completion emits a step with id, name, status, summarized input and result or error. Summarized input includes `documentId`, `parentId`, `sectionKey`, `title`, `type`, `startDate`, `endDate`, `prompt` and `alt` when present. Step text and content are not persisted in the step input. A `generate_image` step is emitted through `tool_end` with `pending` status, and approval or rejection later updates the persisted step through the approve/reject endpoints.
- Tool errors are returned to the model as JSON tool messages so it can correct arguments and retry within the same response.

### Streaming protocol

- `POST /api/projects/:slug/ai/chats/:chatId/messages` responds with HTTP `200`, `Content-Type: application/x-ndjson; charset=utf-8`, `Cache-Control: no-cache, no-transform` and `X-Accel-Buffering: no`. Each event is one JSON object followed by a newline.
- Events are `chat_updated`, `user_message`, `reasoning_delta`, `assistant_delta`, `tool_start`, `tool_end`, `assistant_message` and `error`.
- `chat_updated` is emitted first only when the first message set the title. `user_message` follows. Reasoning deltas, text deltas and tool steps follow as provider rounds run. `assistant_message` is emitted after saving a non-empty assistant message with its reasoning. An `error` event is emitted after the final message when a stream failure or empty response occurred.
- Errors detected before streaming starts use the regular API error envelope and HTTP status: authentication, project access, edit permission, missing chat, validation, missing provider configuration and missing or invalid model configuration.

### Frontend panel and document synchronization

- `ProjectPageLayout` mounts the AI panel for the loaded project through the `ProjectShell` side-panel slot. The panel renders a fixed bottom-right toggle button when closed. When open, the panel is a sticky side column beside the page content, full width on narrow screens and `28rem` wide on larger screens, and it MUST NOT overlay the content. Opening and closing animates the panel width so the page content column smoothly shrinks and expands; the animation is disabled when the user prefers reduced motion. The closed panel has zero width, is hidden from assistive technology and is inert.
- The panel has a chat-list view and an open-chat view. It opens on the chat list by default. The list header shows the assistant title and close action; the list body shows a localized new chat action, loading, list error with retry and empty list states, and chat rows with the title and a delete action. Clicking a row opens that chat; creating a chat opens its empty conversation. The open-chat header shows a back action, the chat title, a gear model-settings action and a close action; back returns to the list without auto-opening another chat. The gear toggles a settings panel below the header with separate localized text-model and image-model selectors and the description of each selected model. The current document context bar appears only in the open-chat view when a document route is active and shows the localized document title from the document tree store or `#<id>`.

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
- The composer has a textarea, send and stop actions, and is disabled while sending. `Enter` sends and `Shift+Enter` inserts a newline; IME composition does not send. The send action is disabled for empty drafts. No visible keyboard-shortcut hint is rendered under the composer, and no model selector is placed in the composer.
- Model settings load from `GET /api/projects/:slug/ai/models` and are split into text models (`type: "TEXT"`) and image models (`type: "IMAGE"`). Each selector displays the active chat's selected model for its type, falling back to the model marked `isDefault` for that type or the first model of that type. Changing one selection persists only that field through `PATCH /api/projects/:slug/ai/chats/:chatId` (`{ modelId }` or `{ imageModelId }`). Selectors are disabled while sending or updating, and show localized loading, retryable load error, empty and description states.
- Opening the panel loads chats and models once for the current project and displays the chat list without auto-opening a chat. Selecting a chat loads only its messages; the back action returns to the list. Chat creation, deletion, chat switching and model selection are disabled while a response is streaming. Closing the panel preserves loaded state, and switching the project slug resets the state to the chat list and reloads chats and models if the panel is open.
- Sending with no active chat creates one first. If creating the chat or sending fails before a `user_message` event is received, the draft is restored and a localized error is shown. Starting a send flushes the active document draft through the document entity registry.
- On a successful `tool_end` for `create_document`, `update_document` or `delete_document`, the model forces a refresh of the document tree store. Updating the active document triggers a document reload. If deletion leaves no tree summary for the active document id, the model navigates to the project page. Failure to refresh the tree is logged and does not break the stream.
- A persisted or streamed `generate_image` step with status `pending` and a `generationId` renders a native shadcn-vue `Item` confirmation row (not a modal or dialog) with the localized target document title, image model name, prompt and Deny and Approve `Button`s. While sending or an image action is in flight, both buttons are disabled and the active action shows a spinner or approving label. Approval calls `POST /api/projects/:slug/ai/chats/:chatId/image-generations/:generationId/approve`, replaces the message from the response and refreshes the document tree; if the target document is currently active, the model calls `requestDocumentReload(documentId)`. Rejection calls the corresponding `/reject` endpoint and replaces the message without refreshing documents. A failed approval shows a localized error and reloads the active chat from the server.
- Tool steps render as trace lines with status icons and localized running, pending, done and error labels using result or input title. Completed create and update steps with a result document id link to the localized document route without underlined link styling. Completed `generate_image` and mutating document steps use the localized document link; error steps show a localized message for known document or image error codes or a generic tool error.
- API and stream errors are mapped to localized messages for network failures, forbidden edit, missing project, missing chat, missing model, model not configured, model type mismatch, missing image model, missing provider configuration, unavailable provider, provider error, tool limit, empty response, validation failure, missing or already handled image request, image generation failure, rejection and stream failure. Model loading, model update, image generation approval and image rejection failures have separate localized fallback messages. After a failed approval the frontend reloads the active chat so the persisted failed step is shown.

## API contracts

The base path is `/api`. All endpoints require bearer authentication, project access and owner or `EDIT` membership. `:chatId` is an integer path parameter.

| Method | Path | Access | Request | Success |
| --- | --- | --- | --- | --- |
| `GET` | `/api/projects/:slug/ai/models` | Project edit | None | `200` with `AiModel[]` ordered by `id` ascending |
| `GET` | `/api/projects/:slug/ai/chats` | Project edit | None | `200` with `AiChatSummary[]` |
| `POST` | `/api/projects/:slug/ai/chats` | Project edit | `{ "title"?: string, "modelId"?: integer, "imageModelId"?: integer }` | `201` with `AiChatSummary` |
| `PATCH` | `/api/projects/:slug/ai/chats/:chatId` | Project edit and chat owner | `{ "modelId"?: integer, "imageModelId"?: integer }` (at least one) | `200` with `AiChatSummary` |
| `GET` | `/api/projects/:slug/ai/chats/:chatId` | Project edit and chat owner | None | `200` with `AiChatDetail` |
| `DELETE` | `/api/projects/:slug/ai/chats/:chatId` | Project edit and chat owner | None | `204` with an empty body |
| `POST` | `/api/projects/:slug/ai/chats/:chatId/messages` | Project edit and chat owner | `{ "content": string, "currentDocumentId"?: integer \| null }` | `200` with an NDJSON event stream |
| `POST` | `/api/projects/:slug/ai/chats/:chatId/image-generations/:generationId/approve` | Project edit and chat owner | None | `200` with `AiImageGenerationActionResponse` |
| `POST` | `/api/projects/:slug/ai/chats/:chatId/image-generations/:generationId/reject` | Project edit and chat owner | None | `200` with `AiImageGenerationActionResponse` |

### Error responses

| Status | `errorCode` | When |
| --- | --- | --- |
| `400` | `validation_failed` | Chat title, model ids, message content, document id or unknown fields fail validation; message content is blank or longer than 20,000 characters; a model id is not a positive integer; a chat update omits both `modelId` and `imageModelId` |
| `400` | `ai_model_type_mismatch` | `modelId` is not a `TEXT` model or `imageModelId` is not an `IMAGE` model when creating or updating a chat |
| `400` | `invalid_document_image_type` | Generated image is not a supported PNG, JPEG, WebP or GIF during approval |
| `401` | Shared auth errors | Missing, invalid or expired bearer credentials |
| `403` | `edit_forbidden` | Project is accessible but the requester is not the owner or an `EDIT` member |
| `404` | `project_not_found` | Project does not exist or is private without access |
| `404` | `ai_chat_not_found` | Chat does not exist, belongs to another project or belongs to another user |
| `404` | `ai_model_not_found` | `modelId` or `imageModelId` does not match any `AiModel` row when creating or updating a chat |
| `404` | `ai_image_generation_not_found` | Image generation does not exist or belongs to another chat |
| `409` | `ai_image_generation_not_pending` | Approve or reject targets a generation that is no longer `PENDING` or lost the atomic claim |
| `413` | `document_image_too_large` | Generated image exceeds the 20 MB generated-image limit |
| `502` | `ai_provider_error` | ProxyAPI returned an HTTP, response or image-decoding error during approval |
| `503` | `ai_not_configured` | `PROXYAPI_API_KEY` is empty or missing when sending a message or approving image generation |
| `503` | `ai_model_not_configured` | Neither the chat text model nor the default `AI_MODEL` key resolves to a `TEXT` `AiModel` row when sending a message |
| `503` | `ai_image_model_not_configured` | Neither the chat image model nor the default `AI_IMAGE_MODEL` key resolves to an `IMAGE` `AiModel` row on approval |
| `503` | `ai_provider_unavailable` | Network failure reaching ProxyAPI during approval |
| `500` | `image_generation_failed` | Unexpected approval failure or unsupported storage error |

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
| `ai_image_model_not_configured` | `generate_image` has no effective `IMAGE` model |
| `internal_error` | Unexpected backend error during tool execution |

During image approval or rejection the persisted step error also uses:

| `error.code` | When |
| --- | --- |
| `image_generation_rejected` | User clicked Deny |
| `ai_provider_error` | ProxyAPI failed, returned an invalid image or image decoding failed |
| `ai_provider_unavailable` | Network failure reaching ProxyAPI |
| `image_generation_failed` | Unexpected failure while processing the approved image |
| `document_not_found` | Target document was deleted after the pending request was created |
| `invalid_document_image_type` | Returned bytes are not a supported PNG, JPEG, WebP or GIF |
| `document_image_too_large` | Returned image exceeds 20 MB |
| `edit_forbidden` | Requester lost edit access before approval |

## Data formats

### Enums

- `AiMessageRole`: `USER` or `ASSISTANT`.
- `AiModelType`: `TEXT` or `IMAGE`.
- `AiImageGenerationStatus`: `PENDING`, `PROCESSING`, `APPROVED`, `REJECTED` or `FAILED`.

### Database models

`AiModel`:

| Field | Type | Rules |
| --- | --- | --- |
| `id` | integer | Primary key, auto-incremented |
| `name` | string | Display name shown in the model selector |
| `key` | string | Unique provider model key passed as `model` to ProxyAPI |
| `type` | enum | `AiModelType`, default `TEXT` |
| `description` | string | Default empty string; purpose, quality and cost description shown in settings |
| `chats` | relation | `AiChat[]` selected as text model |
| `imageChats` | relation | `AiChat[]` selected as image model |
| `imageGenerations` | relation | `AiImageGeneration[]` associated image model |

`AiChat`:

| Field | Type | Rules |
| --- | --- | --- |
| `id` | integer | Primary key, auto-incremented |
| `projectId` | integer | Foreign key to `Project.id`, cascade delete |
| `userId` | integer | Foreign key to `User.id`, cascade delete |
| `modelId` | integer or `null` | Foreign key to `AiModel.id`, `SET NULL` on delete; optional selected text model |
| `imageModelId` | integer or `null` | Foreign key to `AiModel.id`, `SET NULL` on delete; optional selected image model |
| `title` | string | Default empty string; API maximum 120 characters |
| `createdAt` | timestamp | Creation time |
| `updatedAt` | timestamp | Update time |
| `messages` | relation | `AiMessage[]` |
| `imageGenerations` | relation | `AiImageGeneration[]` |

`AiChat` has indexes on `(projectId, userId)`, `userId`, `modelId` and `imageModelId`.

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
| `imageGenerations` | relation | `AiImageGeneration[]` linked to the assistant message |

`AiMessage` has an index on `chatId`.

`AiImageGeneration`:

| Field | Type | Rules |
| --- | --- | --- |
| `id` | integer | Primary key, auto-incremented |
| `chatId` | integer | Foreign key to `AiChat.id`, cascade delete |
| `messageId` | integer or `null` | Foreign key to `AiMessage.id`, `SET NULL` on delete; assistant message containing the step |
| `imageModelId` | integer or `null` | Foreign key to `AiModel.id`, `SET NULL` on delete; effective image model snapshot selection |
| `stepId` | string | Tool-call id of the `generate_image` step |
| `documentId` | integer | Target project document id; not a database foreign key so deleted-document failures stay explicit |
| `prompt` | string | Visual prompt up to 4,000 characters |
| `alt` | string | Alternative text up to 300 characters, default empty string |
| `status` | enum | `AiImageGenerationStatus`, default `PENDING` |
| `imageId` | integer or `null` | Inserted `DocumentImage.id` after approval |
| `errorCode` | string or `null` | Sanitized error code after failure |
| `createdAt` | timestamp | Creation time |
| `updatedAt` | timestamp | Update time |

`AiImageGeneration` has indexes on `chatId`, `messageId` and `imageModelId`.

### API objects

`AiChatSummary`:

```json
{
  "id": 11,
  "projectId": 10,
  "modelId": 2,
  "imageModelId": 3,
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
  "type": "TEXT",
  "description": "Economical text model ... ProxyAPI pricing ...",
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

`status` is `running`, `pending`, `done` or `error`. Error steps contain `error: { "code": string, "message": string }` instead of `result`. `input` contains only summarized fields and never full document content. A pending `generate_image` step has input `{ "documentId", "prompt", "alt"? }` and result `{ "documentId", "title", "generationId", "modelName" }`; after approval the done result adds `imageId`, `url` and `modelName`.

`AiImageGeneration`:

```json
{
  "id": 42,
  "chatId": 11,
  "messageId": 15,
  "imageModelId": 3,
  "stepId": "call_image",
  "documentId": 20,
  "prompt": "Portrait of the heroine ...",
  "alt": "Heroine portrait",
  "status": "PENDING",
  "imageId": null,
  "errorCode": null,
  "createdAt": "2026-01-03T10:01:00.000Z",
  "updatedAt": "2026-01-03T10:01:00.000Z"
}
```

`AiImageGenerationActionResponse` contains `generation: AiImageGeneration` and `message: AiMessage | null`.

### Request validation

- Create chat: `title` is optional, trimmed and at most 120 characters; `modelId` and `imageModelId` are optional positive integers. Update chat: `modelId` and `imageModelId` are optional positive integers and at least one MUST be present. Unknown fields are rejected.
- Send message: `content` is required, trimmed, non-empty and at most 20,000 characters; `currentDocumentId` is optional signed integer accepting a positive document id or built-in section virtual id (`-1`, `-2`, `-3`), or `null`; unknown fields are rejected.
- Tool schemas are strict; `create_document` requires exactly one of positive `parentId` or `sectionKey`; document ids accept non-zero signed integers; document titles in create calls are trimmed, non-empty and at most 200 characters; content is at most 1,000,000 characters; dates match `YYYY-MM-DD`; `generate_image` requires a nonzero `documentId`, trimmed non-empty `prompt` up to 4,000 characters and optional trimmed non-empty `alt` up to 300 characters.

### Environment configuration

| Variable | Rules |
| --- | --- |
| `PROXYAPI_BASE_URL` | Optional URL, default `https://api.proxyapi.ru/v1` |
| `PROXYAPI_API_KEY` | Optional; empty or missing disables message sending with `ai_not_configured` |
| `AI_MODEL` | Optional default text model key; defaults to `deepseek/deepseek-v4.1-flash-1214`. Used to choose the default `TEXT` `AiModel` and compute `isDefault`; must match a `TEXT` row in `AiModel` for fallback sending to work. |
| `AI_IMAGE_MODEL` | Optional default image model key; defaults to `qwen/qwen-image-2.1-turbo`. Used to choose the default `IMAGE` `AiModel` and compute `isDefault`; must match an `IMAGE` row in `AiModel` for fallback image generation to work. |

## Acceptance criteria

- Owner and `EDIT` members see the AI toggle on project pages; `READ` members and public non-members do not and receive `403 edit_forbidden` from all AI endpoints.
- The seeder creates two DeepSeek text models and four Qwen image models idempotently with purpose, quality and cost descriptions; owners and `EDIT` members can list them, select text and image models per chat in header settings with persisted selection, and send subsequent messages or approved image requests with the selected model keys; unknown model ids return `404 ai_model_not_found`, wrong types return `400 ai_model_type_mismatch`, and missing effective model configuration returns `503 ai_model_not_configured` or `ai_image_model_not_configured`.
- Users can create, list, open and delete only their own chats; the panel shows the chat list first, opens a chat on click or creation, returns to the list with the back button, and deletion removes the chat and messages without changing project documents.
- Sending the first message derives the chat title from the normalized prompt and emits `chat_updated`; subsequent messages reuse the title.
- Prompts stream NDJSON events in the documented order, including separate reasoning deltas, and persist user and assistant messages with reasoning and tool steps.
- Assistant reasoning is shown in an auto-opened collapsible block while streaming and collapsed by default for completed messages; tool steps render as trace lines with status icons including pending approval and non-underlined document links.
- Assistant replies and streamed assistant text render Markdown headings, emphasis, lists, code, blockquotes, tables and safe links without executing raw HTML; user messages remain plain text.
- Tool calls execute document operations through `DocumentsService`, enforce required dates and system-section protection, allow any selectable non-`SECTION` type under any document or built-in section, and appear as localized tool steps in the UI.
- A world-and-story prompt can create and fill multiple documents in one turn, including a dated story under `PLOT`, within the 40-round tool limit.
- The current document is sent with messages and pending editor edits are flushed before sending; updated active documents reload and deleted active documents navigate to the project page.
- Image generation happens only after an explicit user request and explicit approval of the pending native `Item` confirmation; denying makes no provider call and no document change. Approval calls ProxyAPI Image API with the selected image model, stores bytes in S3 as `DocumentImage`, prepends a Markdown link to the target document or section, returns the updated generation and assistant message, and refreshes the tree and active document; provider or storage failures are sanitized and leave the document unchanged.
- The open AI panel sits beside the page content without covering it and animates its width while the page content column adjusts; narrow screens use the full panel width and reduced-motion users get no width transition.
- Missing `PROXYAPI_API_KEY` returns `503 ai_not_configured`; provider failures preserve the user message and emit a sanitized error event.
- Stopping generation aborts the client and upstream requests and preserves any partial assistant content or steps.
- Backend unit and e2e tests and frontend component and API tests cover model seeding (text and image metadata), model listing and separate selection, provider key resolution, streaming, document tools, pending image approvals, rejection, failures, S3 storage and document prepend, chat ownership, permissions, errors, draft flush and document synchronization without calling the real ProxyAPI. The composer renders no model selector and no shortcut hint text.
