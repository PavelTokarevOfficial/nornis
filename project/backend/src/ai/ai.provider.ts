export const AI_PROVIDER = Symbol('AI_PROVIDER');

export interface AiToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string;
  };
}

export type AiChatMessage =
  | { role: 'system'; content: string }
  | { role: 'user'; content: string }
  | {
      role: 'assistant';
      content: string | null;
      tool_calls?: AiToolCall[];
    }
  | { role: 'tool'; content: string; tool_call_id: string; name?: string };

export interface AiToolDefinition {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

export interface AiCompletionRequest {
  model: string;
  messages: AiChatMessage[];
  tools?: AiToolDefinition[];
  signal?: AbortSignal;
}

export type AiProviderChunk =
  | { type: 'reasoning_delta'; delta: string }
  | { type: 'content_delta'; delta: string }
  | {
      type: 'tool_call_delta';
      index: number;
      id?: string;
      name?: string;
      argumentsDelta?: string;
    }
  | { type: 'finish'; reason: string | null };

export interface AiImageGenerationRequest {
  model: string;
  prompt: string;
  signal?: AbortSignal;
}

export interface AiGeneratedImage {
  buffer: Buffer;
  mimeType: string;
}

export interface AiProvider {
  streamChatCompletion(
    request: AiCompletionRequest,
  ): AsyncIterable<AiProviderChunk>;
  generateImage(request: AiImageGenerationRequest): Promise<AiGeneratedImage>;
}

export class AiProviderError extends Error {
  readonly code: string;
  readonly status?: number;

  constructor(code: string, message: string, options?: { status?: number }) {
    super(message);
    this.name = 'AiProviderError';
    this.code = code;
    this.status = options?.status;
  }
}
