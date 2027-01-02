import {
  AiProviderError,
  type AiCompletionRequest,
  type AiGeneratedImage,
  type AiImageGenerationRequest,
  type AiProvider,
  type AiProviderChunk,
} from './ai.provider.js';

interface ProxyApiProviderOptions {
  baseUrl: string;
  apiKey: string;
  fetchFn?: typeof fetch;
}

interface ProviderChunkPayload {
  choices?: Array<{
    delta?: {
      content?: unknown;
      reasoning_content?: unknown;
      reasoning?: unknown;
      tool_calls?: Array<{
        index?: unknown;
        id?: unknown;
        function?: {
          name?: unknown;
          arguments?: unknown;
        };
      }>;
    };
    finish_reason?: unknown;
  }>;
  error?: {
    message?: unknown;
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function detectImageMime(buffer: Buffer): string {
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return 'image/png';
  }
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return 'image/jpeg';
  }
  if (
    buffer.length >= 12 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'image/webp';
  }
  if (
    buffer.length >= 6 &&
    (buffer.toString('ascii', 0, 6) === 'GIF87a' ||
      buffer.toString('ascii', 0, 6) === 'GIF89a')
  ) {
    return 'image/gif';
  }
  return 'application/octet-stream';
}

export class ProxyApiProvider implements AiProvider {
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly fetchFn: typeof fetch;

  constructor(options: ProxyApiProviderOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, '');
    this.apiKey = options.apiKey;
    this.fetchFn = options.fetchFn ?? fetch;
  }

  async generateImage(
    request: AiImageGenerationRequest,
  ): Promise<AiGeneratedImage> {
    let response: Response;
    try {
      response = await this.fetchFn(`${this.baseUrl}/images/generations`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          model: request.model,
          prompt: request.prompt,
          n: 1,
          response_format: 'b64_json',
        }),
        signal: request.signal,
      });
    } catch {
      throw new AiProviderError(
        'ai_provider_unavailable',
        'AI provider request failed',
      );
    }

    if (!response.ok) {
      await response.text().catch(() => '');
      throw new AiProviderError(
        'ai_provider_error',
        `AI provider returned HTTP ${response.status}`,
        { status: response.status },
      );
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new AiProviderError(
        'ai_provider_error',
        'AI provider returned an invalid image response',
      );
    }
    const data =
      isRecord(payload) && Array.isArray(payload.data) ? payload.data : [];
    const first = data[0];
    const encoded =
      isRecord(first) && typeof first.b64_json === 'string'
        ? first.b64_json
        : '';
    if (!encoded) {
      throw new AiProviderError(
        'ai_provider_error',
        'AI provider did not return an image',
      );
    }
    const buffer = Buffer.from(encoded, 'base64');
    if (buffer.length === 0) {
      throw new AiProviderError(
        'ai_provider_error',
        'AI provider returned an empty image',
      );
    }
    return { buffer, mimeType: detectImageMime(buffer) };
  }

  async *streamChatCompletion(
    request: AiCompletionRequest,
  ): AsyncIterable<AiProviderChunk> {
    let response: Response;
    try {
      response = await this.fetchFn(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          model: request.model,
          messages: request.messages,
          tools: request.tools?.length
            ? request.tools
            : undefined,
          tool_choice: request.tools?.length ? 'auto' : undefined,
          stream: true,
        }),
        signal: request.signal,
      });
    } catch {
      throw new AiProviderError(
        'ai_provider_unavailable',
        'AI provider request failed',
      );
    }

    if (!response.ok) {
      await response.text().catch(() => '');
      throw new AiProviderError(
        'ai_provider_error',
        `AI provider returned HTTP ${response.status}`,
        { status: response.status },
      );
    }

    const body = response.body;
    if (!body) {
      throw new AiProviderError(
        'ai_provider_error',
        'AI provider returned an empty response',
      );
    }

    const reader = body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          break;
        }
        buffer += decoder.decode(value, { stream: true });
        let newlineIndex = buffer.indexOf('\n');
        while (newlineIndex !== -1) {
          const line = buffer.slice(0, newlineIndex).replace(/\r$/, '');
          buffer = buffer.slice(newlineIndex + 1);
          for (const chunk of this.parseLine(line)) {
            if (chunk.done) {
              return;
            }
            if (chunk.value) {
              yield chunk.value;
            }
          }
          newlineIndex = buffer.indexOf('\n');
        }
      }

      const tail = `${buffer}${decoder.decode()}`.trim();
      if (tail.length > 0) {
        for (const chunk of this.parseLine(tail)) {
          if (chunk.done) {
            return;
          }
          if (chunk.value) {
            yield chunk.value;
          }
        }
      }
    } finally {
      reader.releaseLock();
    }
  }

  private *parseLine(line: string): Generator<
    { done: true; value: null } | { done: false; value: AiProviderChunk }
  > {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith(':') || !trimmed.startsWith('data:')) {
      return;
    }
    const data = trimmed.slice(5).trim();
    if (!data) {
      return;
    }
    if (data === '[DONE]') {
      yield { done: true, value: null };
      return;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(data);
    } catch {
      throw new AiProviderError(
        'ai_provider_error',
        'AI provider returned an invalid stream event',
      );
    }
    if (!isRecord(parsed)) {
      return;
    }
    const payload = parsed as ProviderChunkPayload;
    if (payload.error) {
      const message =
        typeof payload.error.message === 'string'
          ? payload.error.message
          : 'AI provider returned an error';
      throw new AiProviderError('ai_provider_error', message);
    }
    const choice = Array.isArray(payload.choices)
      ? payload.choices[0]
      : undefined;
    if (!choice) {
      return;
    }

    const delta = choice.delta;
    const reasoning =
      delta && typeof delta.reasoning_content === 'string'
        ? delta.reasoning_content
        : delta && typeof delta.reasoning === 'string'
          ? delta.reasoning
          : '';
    if (reasoning.length > 0) {
      yield {
        done: false,
        value: { type: 'reasoning_delta', delta: reasoning },
      };
    }
    if (delta && typeof delta.content === 'string' && delta.content.length > 0) {
      yield {
        done: false,
        value: { type: 'content_delta', delta: delta.content },
      };
    }
    if (delta && Array.isArray(delta.tool_calls)) {
      for (const toolCall of delta.tool_calls) {
        if (!isRecord(toolCall)) {
          continue;
        }
        const index =
          typeof toolCall.index === 'number' ? toolCall.index : 0;
        const fn = isRecord(toolCall.function) ? toolCall.function : null;
        yield {
          done: false,
          value: {
            type: 'tool_call_delta',
            index,
            ...(typeof toolCall.id === 'string' && toolCall.id.length > 0
              ? { id: toolCall.id }
              : {}),
            ...(fn && typeof fn.name === 'string' && fn.name.length > 0
              ? { name: fn.name }
              : {}),
            ...(fn && typeof fn.arguments === 'string'
              ? { argumentsDelta: fn.arguments }
              : {}),
          },
        };
      }
    }
    if (typeof choice.finish_reason === 'string') {
      yield {
        done: false,
        value: { type: 'finish', reason: choice.finish_reason },
      };
    } else if (choice.finish_reason === null) {
      yield { done: false, value: { type: 'finish', reason: null } };
    }
  }
}
