export type AiMessageRole = 'USER' | 'ASSISTANT'

export type AiModelType = 'TEXT' | 'IMAGE'

export type AiToolName =
  | 'list_documents'
  | 'get_document'
  | 'create_document'
  | 'update_document'
  | 'delete_document'
  | 'generate_image'

export interface AiToolStepInput {
  documentId?: number
  parentId?: number
  sectionKey?: string
  title?: string
  type?: string
  startDate?: string
  endDate?: string
  prompt?: string
  alt?: string
}

export interface AiToolStepResult {
  documentId?: number
  title?: string
  count?: number
  generationId?: number
  imageId?: number
  url?: string
  modelName?: string
}

export interface AiToolStepError {
  code: string
  message: string
}

export interface AiToolStep {
  id: string
  name: AiToolName | string
  status: 'running' | 'pending' | 'done' | 'error'
  input: AiToolStepInput
  result?: AiToolStepResult
  error?: AiToolStepError
}

export interface AiMessage {
  id: number
  chatId: number
  role: AiMessageRole
  content: string
  reasoning: string
  steps: AiToolStep[]
  createdAt: string
}

export interface AiModel {
  id: number
  name: string
  key: string
  type: AiModelType
  description: string
  isDefault: boolean
}

export interface AiChatSummary {
  id: number
  projectId: number
  modelId: number | null
  imageModelId: number | null
  title: string
  createdAt: string
  updatedAt: string
}

export interface AiChatDetail extends AiChatSummary {
  messages: AiMessage[]
}

export type AiImageGenerationStatus = 'PENDING' | 'PROCESSING' | 'APPROVED' | 'REJECTED' | 'FAILED'

export interface AiImageGeneration {
  id: number
  chatId: number
  messageId: number | null
  imageModelId: number | null
  stepId: string
  documentId: number
  prompt: string
  alt: string
  status: AiImageGenerationStatus
  imageId: number | null
  errorCode: string | null
  createdAt: string
  updatedAt: string
}

export interface AiImageGenerationActionResponse {
  generation: AiImageGeneration
  message: AiMessage | null
}

export interface AiStreamError {
  code: string
  message: string
}

export type AiStreamEvent =
  | { type: 'user_message'; message: AiMessage }
  | { type: 'chat_updated'; chat: AiChatSummary }
  | { type: 'reasoning_delta'; delta: string }
  | { type: 'assistant_delta'; delta: string }
  | { type: 'tool_start'; step: AiToolStep }
  | { type: 'tool_end'; step: AiToolStep }
  | { type: 'assistant_message'; message: AiMessage }
  | { type: 'error'; error: AiStreamError }
