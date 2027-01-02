import { describe, expect, it, vi } from 'vitest';
import {
  AiProviderError,
  type AiCompletionRequest,
  type AiProviderChunk,
} from './ai.provider.js';
import { ProxyApiProvider } from './proxyapi.provider.js';

const request: AiCompletionRequest = {
  model: 'deepseek/deepseek-v4.1-flash-1214',
  messages: [{ role: 'user', content: 'Привет' }],
  tools: [
    {
      type: 'function',
      function: {
        name: 'get_document',
        description: 'Read a document',
        parameters: { type: 'object', properties: {} },
      },
    },
  ],
};

function streamResponse(chunks: string[], status = 200): Response {
  const encoder = new TextEncoder();
  return new Response(
    new ReadableStream({
      start(controller) {
        for (const chunk of chunks) {
          controller.enqueue(encoder.encode(chunk));
        }
        controller.close();
      },
    }),
    { status },
  );
}

async function collect(
  iterable: AsyncIterable<AiProviderChunk>,
): Promise<AiProviderChunk[]> {
  const chunks: AiProviderChunk[] = [];
  for await (const chunk of iterable) {
    chunks.push(chunk);
  }
  return chunks;
}

describe('ProxyApiProvider', () => {
  it('sends an OpenAI-compatible streaming request and parses SSE chunks', async () => {
    const fetchFn = vi.fn(async () =>
      streamResponse([
        'data: {"choices":[{"delta":{"content":"При"}}]}\n\n',
        'data: {"choices":[{"delta":{"content":"вет"}}]}\n\n: keep-alive\n\ndata: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"call_1","function":{"name":"get_document","arguments":"{\\"documentId\\":"}}]}}]}\n\n',
        'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"function":{"arguments":"5}"}}]},"finish_reason":"tool_calls"}]}\n\ndata: [DONE]\n\n',
      ]),
    );
    const provider = new ProxyApiProvider({
      baseUrl: 'https://api.proxyapi.ru/v1/',
      apiKey: 'test-key',
      fetchFn: fetchFn as unknown as typeof fetch,
    });

    const chunks = await collect(provider.streamChatCompletion(request));

    expect(fetchFn).toHaveBeenCalledTimes(1);
    const [url, init] = fetchFn.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe('https://api.proxyapi.ru/v1/chat/completions');
    expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({
      'Content-Type': 'application/json',
      Authorization: 'Bearer test-key',
    });
    const body = typeof init.body === 'string' ? init.body : '';
    expect(JSON.parse(body)).toMatchObject({
      model: 'deepseek/deepseek-v4.1-flash-1214',
      stream: true,
      messages: request.messages,
      tools: request.tools,
      tool_choice: 'auto',
    });

    expect(chunks).toEqual([
      { type: 'content_delta', delta: 'При' },
      { type: 'content_delta', delta: 'вет' },
      {
        type: 'tool_call_delta',
        index: 0,
        id: 'call_1',
        name: 'get_document',
        argumentsDelta: '{"documentId":',
      },
      {
        type: 'tool_call_delta',
        index: 0,
        argumentsDelta: '5}',
      },
      { type: 'finish', reason: 'tool_calls' },
    ]);
  });

  it('streams reasoning_content deltas separately from content', async () => {
    const fetchFn = vi.fn(async () =>
      streamResponse([
        'data: {"choices":[{"delta":{"reasoning_content":"Мысль "}}]}\n\n',
        'data: {"choices":[{"delta":{"reasoning_content":"дальше"}}]}\n\n',
        'data: {"choices":[{"delta":{"content":"Ответ"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n',
      ]),
    );
    const provider = new ProxyApiProvider({
      baseUrl: 'https://api.proxyapi.ru/v1',
      apiKey: 'key',
      fetchFn: fetchFn as unknown as typeof fetch,
    });

    const chunks = await collect(provider.streamChatCompletion(request));

    expect(chunks).toEqual([
      { type: 'reasoning_delta', delta: 'Мысль ' },
      { type: 'reasoning_delta', delta: 'дальше' },
      { type: 'content_delta', delta: 'Ответ' },
      { type: 'finish', reason: 'stop' },
    ]);
  });

  it('handles a stream that ends without a trailing newline', async () => {
    const fetchFn = vi.fn(async () =>
      streamResponse([
        'data: {"choices":[{"delta":{"content":"ok"},"finish_reason":"stop"}]}',
      ]),
    );
    const provider = new ProxyApiProvider({
      baseUrl: 'https://api.proxyapi.ru/v1',
      apiKey: 'key',
      fetchFn: fetchFn as unknown as typeof fetch,
    });

    const chunks = await collect(
      provider.streamChatCompletion({ model: 'm', messages: [] }),
    );
    expect(chunks).toEqual([
      { type: 'content_delta', delta: 'ok' },
      { type: 'finish', reason: 'stop' },
    ]);
    const [, init] = fetchFn.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    const rawBody = typeof init.body === 'string' ? init.body : '';
    const body = JSON.parse(rawBody) as Record<string, unknown>;
    expect(body.tools).toBeUndefined();
    expect(body.tool_choice).toBeUndefined();
  });

  it('throws a provider error for HTTP failures without exposing details', async () => {
    const fetchFn = vi.fn(async () =>
      new Response('{"error":{"message":"secret upstream detail"}}', {
        status: 502,
      }),
    );
    const provider = new ProxyApiProvider({
      baseUrl: 'https://api.proxyapi.ru/v1',
      apiKey: 'key',
      fetchFn: fetchFn as unknown as typeof fetch,
    });

    await expect(
      collect(provider.streamChatCompletion(request)),
    ).rejects.toMatchObject({
      name: 'AiProviderError',
      code: 'ai_provider_error',
      status: 502,
    });
  });

  it('throws a provider error for network failures and stream errors', async () => {
    const failingFetch = vi.fn(async () => {
      throw new TypeError('fetch failed');
    });
    const provider = new ProxyApiProvider({
      baseUrl: 'https://api.proxyapi.ru/v1',
      apiKey: 'key',
      fetchFn: failingFetch as unknown as typeof fetch,
    });
    await expect(
      collect(provider.streamChatCompletion(request)),
    ).rejects.toMatchObject({
      code: 'ai_provider_unavailable',
    });

    const errorStreamProvider = new ProxyApiProvider({
      baseUrl: 'https://api.proxyapi.ru/v1',
      apiKey: 'key',
      fetchFn: vi.fn(async () =>
        streamResponse([
          'data: {"error":{"message":"bad request"}}\n\n',
        ]),
      ) as unknown as typeof fetch,
    });
    await expect(
      collect(errorStreamProvider.streamChatCompletion(request)),
    ).rejects.toBeInstanceOf(AiProviderError);

    const invalidStreamProvider = new ProxyApiProvider({
      baseUrl: 'https://api.proxyapi.ru/v1',
      apiKey: 'key',
      fetchFn: vi.fn(async () =>
        streamResponse(['data: not-json\n\n']),
      ) as unknown as typeof fetch,
    });
    await expect(
      collect(invalidStreamProvider.streamChatCompletion(request)),
    ).rejects.toMatchObject({
      code: 'ai_provider_error',
    });
  });
});
