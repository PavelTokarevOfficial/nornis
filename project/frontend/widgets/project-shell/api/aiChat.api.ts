import type { ApiClient } from '~~/shared/api'
import type {
  AiChatDetail,
  AiChatSummary,
  AiImageGenerationActionResponse,
  AiModel,
  AiStreamEvent
} from '../model/aiChat.types'

function projectPath(slug: string): string {
  return `/projects/${encodeURIComponent(slug)}`
}

function chatsPath(slug: string): string {
  return `${projectPath(slug)}/ai/chats`
}

export function listAiModels(api: ApiClient, slug: string): Promise<AiModel[]> {
  return api.request<AiModel[]>(`${projectPath(slug)}/ai/models`)
}

export function listAiChats(api: ApiClient, slug: string): Promise<AiChatSummary[]> {
  return api.request<AiChatSummary[]>(chatsPath(slug))
}

export function createAiChat(
  api: ApiClient,
  slug: string,
  payload: { title?: string; modelId?: number; imageModelId?: number } = {}
): Promise<AiChatSummary> {
  return api.request<AiChatSummary>(chatsPath(slug), {
    method: 'POST',
    body: payload
  })
}

export function updateAiChat(
  api: ApiClient,
  slug: string,
  chatId: number,
  payload: { modelId?: number; imageModelId?: number }
): Promise<AiChatSummary> {
  return api.request<AiChatSummary>(`${chatsPath(slug)}/${chatId}`, {
    method: 'PATCH',
    body: payload
  })
}

export function getAiChat(api: ApiClient, slug: string, chatId: number): Promise<AiChatDetail> {
  return api.request<AiChatDetail>(`${chatsPath(slug)}/${chatId}`)
}

export async function deleteAiChat(api: ApiClient, slug: string, chatId: number): Promise<void> {
  await api.request<undefined>(`${chatsPath(slug)}/${chatId}`, {
    method: 'DELETE'
  })
}

export function approveAiImage(
  api: ApiClient,
  slug: string,
  chatId: number,
  generationId: number
): Promise<AiImageGenerationActionResponse> {
  return api.request<AiImageGenerationActionResponse>(
    `${chatsPath(slug)}/${chatId}/image-generations/${generationId}/approve`,
    { method: 'POST' }
  )
}

export function rejectAiImage(
  api: ApiClient,
  slug: string,
  chatId: number,
  generationId: number
): Promise<AiImageGenerationActionResponse> {
  return api.request<AiImageGenerationActionResponse>(
    `${chatsPath(slug)}/${chatId}/image-generations/${generationId}/reject`,
    { method: 'POST' }
  )
}

export function sendAiMessage(
  api: ApiClient,
  slug: string,
  chatId: number,
  payload: { content: string; currentDocumentId: number | null },
  onEvent: (event: AiStreamEvent) => void | Promise<void>,
  signal?: AbortSignal
): Promise<void> {
  return api.streamNdjson<AiStreamEvent>(
    `${chatsPath(slug)}/${chatId}/messages`,
    {
      method: 'POST',
      body: payload,
      ...(signal ? { signal } : {})
    },
    onEvent
  )
}
