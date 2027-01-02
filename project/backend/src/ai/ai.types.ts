export const DEFAULT_AI_MODEL = 'deepseek/deepseek-v4.1-flash-1214';

export type AiMessageRole = 'USER' | 'ASSISTANT';

export type AiToolName =
  | 'list_documents'
  | 'get_document'
  | 'create_document'
  | 'update_document'
  | 'delete_document';

export interface AiToolStepInput {
  documentId?: number;
  parentId?: number;
  sectionKey?: string;
  title?: string;
  type?: string;
  startDate?: string;
  endDate?: string;
}

export interface AiToolStepResult {
  documentId?: number;
  title?: string;
  count?: number;
}

export interface AiToolStepError {
  code: string;
  message: string;
}

export interface AiToolStep {
  id: string;
  name: string;
  status: 'running' | 'done' | 'error';
  input: AiToolStepInput;
  result?: AiToolStepResult;
  error?: AiToolStepError;
}

export interface AiMessage {
  id: number;
  chatId: number;
  role: AiMessageRole;
  content: string;
  reasoning: string;
  steps: AiToolStep[];
  createdAt: Date;
}

export interface AiModel {
  id: number;
  name: string;
  key: string;
  isDefault: boolean;
}

export interface AiChatSummary {
  id: number;
  projectId: number;
  modelId: number | null;
  title: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface AiChatDetail extends AiChatSummary {
  messages: AiMessage[];
}

export type AiStreamEvent =
  | { type: 'user_message'; message: AiMessage }
  | { type: 'chat_updated'; chat: AiChatSummary }
  | { type: 'reasoning_delta'; delta: string }
  | { type: 'assistant_delta'; delta: string }
  | { type: 'tool_start'; step: AiToolStep }
  | { type: 'tool_end'; step: AiToolStep }
  | { type: 'assistant_message'; message: AiMessage }
  | { type: 'error'; error: { code: string; message: string } };
