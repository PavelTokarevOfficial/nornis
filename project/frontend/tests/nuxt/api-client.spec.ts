import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, createApiClient } from '~~/shared/api'
import { clearSession, getSession, setSession, type AuthSession } from '~~/shared/session'

const BASE_URL = 'http://api.test/api'
const SESSION: AuthSession = {
  accessToken: 'access-1',
  refreshToken: 'refresh-1',
  user: { id: 1, email: 'user@gmail.com', nickname: 'user', role: 'USER', avatarUrl: null }
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' }
  })
}

describe('shared/api client', () => {
  beforeEach(() => {
    localStorage.clear()
    clearSession()
  })

  it('adds bearer auth, serializes JSON and parses the response', async () => {
    setSession(SESSION)
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      jsonResponse({ id: 1 })
    )
    const api = createApiClient({
      baseUrl: BASE_URL,
      fetchFn: fetchMock as unknown as typeof fetch
    })

    const result = await api.request<{ id: number }>('/auth/me', {
      method: 'POST',
      body: { email: 'user@gmail.com' }
    })

    expect(result).toEqual({ id: 1 })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe(`${BASE_URL}/auth/me`)
    const headers = init.headers as Headers
    expect(headers.get('Authorization')).toBe('Bearer access-1')
    expect(headers.get('Content-Type')).toBe('application/json')
    expect(init.body).toBe(JSON.stringify({ email: 'user@gmail.com' }))
  })

  it('returns undefined for 204 responses', async () => {
    setSession(SESSION)
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }))
    const api = createApiClient({
      baseUrl: BASE_URL,
      fetchFn: fetchMock as unknown as typeof fetch
    })

    await expect(api.request('/auth/logout', { method: 'POST' })).resolves.toBeUndefined()
  })

  it('refreshes on 401 and retries the request with the new access token', async () => {
    setSession(SESSION)
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url === `${BASE_URL}/auth/me`) {
        const headers = init?.headers as Headers
        if (headers.get('Authorization') === 'Bearer access-1') {
          return jsonResponse(
            { statusCode: 401, errorCode: 'unauthorized', message: 'Unauthorized' },
            401
          )
        }
        return jsonResponse({
          id: 1,
          email: 'user@gmail.com',
          nickname: 'user',
          role: 'USER',
          avatarUrl: null
        })
      }
      if (url === `${BASE_URL}/auth/refresh`) {
        return jsonResponse({ accessToken: 'access-2', refreshToken: 'refresh-2' })
      }
      throw new Error(`Unexpected request: ${url}`)
    })
    const api = createApiClient({
      baseUrl: BASE_URL,
      fetchFn: fetchMock as unknown as typeof fetch
    })

    const result = await api.request('/auth/me')

    expect(result).toEqual({
      id: 1,
      email: 'user@gmail.com',
      nickname: 'user',
      role: 'USER',
      avatarUrl: null
    })
    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(getSession()).toEqual({
      ...SESSION,
      accessToken: 'access-2',
      refreshToken: 'refresh-2'
    })
  })

  it('shares one refresh request between concurrent 401 responses', async () => {
    setSession(SESSION)
    let refreshCalls = 0
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const headers = init?.headers as Headers
      if (url === `${BASE_URL}/auth/refresh`) {
        refreshCalls += 1
        return jsonResponse({ accessToken: 'access-2', refreshToken: 'refresh-2' })
      }
      if (headers.get('Authorization') === 'Bearer access-1') {
        return jsonResponse(
          { statusCode: 401, errorCode: 'unauthorized', message: 'Unauthorized' },
          401
        )
      }
      return jsonResponse({ url, id: 1 })
    })
    const api = createApiClient({
      baseUrl: BASE_URL,
      fetchFn: fetchMock as unknown as typeof fetch
    })

    const [first, second] = await Promise.all([
      api.request<{ url: string }>('/auth/me'),
      api.request<{ url: string }>('/projects')
    ])

    expect(refreshCalls).toBe(1)
    expect(first.url).toBe(`${BASE_URL}/auth/me`)
    expect(second.url).toBe(`${BASE_URL}/projects`)
    expect(getSession()?.accessToken).toBe('access-2')
    expect(getSession()?.refreshToken).toBe('refresh-2')
  })

  it('clears the session when refresh fails and does not retry', async () => {
    setSession(SESSION)
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input) === `${BASE_URL}/auth/refresh`) {
        return jsonResponse(
          { statusCode: 401, errorCode: 'unauthorized', message: 'Refresh token reused' },
          401
        )
      }
      return jsonResponse(
        { statusCode: 401, errorCode: 'unauthorized', message: 'Unauthorized' },
        401
      )
    })
    const api = createApiClient({
      baseUrl: BASE_URL,
      fetchFn: fetchMock as unknown as typeof fetch
    })

    await expect(api.request('/auth/me')).rejects.toMatchObject({
      name: 'ApiError',
      status: 401,
      code: 'unauthorized'
    })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(getSession()).toBeNull()
  })

  it('clears the session when the retried request is still unauthorized', async () => {
    setSession(SESSION)
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input) === `${BASE_URL}/auth/refresh`) {
        return jsonResponse({ accessToken: 'access-2', refreshToken: 'refresh-2' })
      }
      return jsonResponse(
        { statusCode: 401, errorCode: 'unauthorized', message: 'Unauthorized' },
        401
      )
    })
    const api = createApiClient({
      baseUrl: BASE_URL,
      fetchFn: fetchMock as unknown as typeof fetch
    })

    await expect(api.request('/auth/me')).rejects.toMatchObject({ status: 401 })
    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(getSession()).toBeNull()
  })

  it('does not refresh or clear the session for login failures', async () => {
    setSession(SESSION)
    const fetchMock = vi.fn(async () =>
      jsonResponse(
        {
          statusCode: 401,
          errorCode: 'invalid_credentials',
          message: 'Invalid email or password'
        },
        401
      )
    )
    const api = createApiClient({
      baseUrl: BASE_URL,
      fetchFn: fetchMock as unknown as typeof fetch
    })

    await expect(
      api.request('/auth/login', {
        method: 'POST',
        body: { email: 'user@gmail.com', password: 'wrong' },
        retryOnUnauthorized: false
      })
    ).rejects.toMatchObject({
      status: 401,
      code: 'invalid_credentials'
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(getSession()).toEqual(SESSION)
  })

  it('parses structured errors and wraps network failures', async () => {
    const errorFetch = vi.fn(async () =>
      jsonResponse(
        {
          statusCode: 400,
          errorCode: 'validation_failed',
          message: 'Validation failed',
          details: { fields: [{ field: 'email', messages: ['bad'] }] }
        },
        400
      )
    )
    const errorApi = createApiClient({
      baseUrl: BASE_URL,
      fetchFn: errorFetch as unknown as typeof fetch
    })
    const error = await errorApi.request('/auth/login').catch((cause: unknown) => cause)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({
      status: 400,
      code: 'validation_failed',
      message: 'Validation failed',
      details: { fields: [{ field: 'email', messages: ['bad'] }] }
    })

    const networkFetch = vi.fn(async () => {
      throw new TypeError('offline')
    })
    const networkApi = createApiClient({
      baseUrl: BASE_URL,
      fetchFn: networkFetch as unknown as typeof fetch
    })
    await expect(networkApi.request('/auth/login')).rejects.toMatchObject({
      status: 0,
      code: 'network_error'
    })
  })
})

describe('shared/api NDJSON streaming', () => {
  beforeEach(() => {
    localStorage.clear()
    clearSession()
  })

  it('streams NDJSON events across chunk boundaries with bearer auth', async () => {
    setSession(SESSION)
    const encoder = new TextEncoder()
    const chunks = [
      encoder.encode('{"type":"chat_updated","n":1}\n{"type":"assistant_delta"'),
      encoder.encode(',"delta":"Привет"}\n'),
      encoder.encode('\r\n{"type":"assistant_message","n":2}\n')
    ]
    let index = 0
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => {
      const stream = new ReadableStream<Uint8Array>({
        pull(controller) {
          const chunk = chunks[index]
          index += 1
          if (!chunk) {
            controller.close()
            return
          }
          controller.enqueue(chunk)
        }
      })
      return new Response(stream, {
        status: 200,
        headers: { 'Content-Type': 'application/x-ndjson' }
      })
    })
    const api = createApiClient({
      baseUrl: BASE_URL,
      fetchFn: fetchMock as unknown as typeof fetch
    })
    const events: unknown[] = []

    await api.streamNdjson(
      '/projects/p/ai/chats/1/messages',
      { method: 'POST', body: { content: 'Привет' } },
      (event) => {
        events.push(event)
      }
    )

    expect(events).toEqual([
      { type: 'chat_updated', n: 1 },
      { type: 'assistant_delta', delta: 'Привет' },
      { type: 'assistant_message', n: 2 }
    ])
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    const headers = init.headers as Headers
    expect(headers.get('Authorization')).toBe('Bearer access-1')
    expect(headers.get('Content-Type')).toBe('application/json')
    expect(init.body).toBe(JSON.stringify({ content: 'Привет' }))
  })

  it('reports invalid stream events as stream errors and preserves abort errors', async () => {
    setSession(SESSION)
    const invalidApi = createApiClient({
      baseUrl: BASE_URL,
      fetchFn: vi.fn(
        async () => new Response('not-json\n', { status: 200 })
      ) as unknown as typeof fetch
    })
    await expect(
      invalidApi.streamNdjson('/stream', { method: 'POST' }, () => {})
    ).rejects.toMatchObject({
      status: 0,
      code: 'stream_error'
    })

    const controller = new AbortController()
    const abortApi = createApiClient({
      baseUrl: BASE_URL,
      fetchFn: vi.fn(
        (_input: RequestInfo | URL, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => {
              reject(new DOMException('Aborted', 'AbortError'))
            })
          })
      ) as unknown as typeof fetch
    })
    const pending = abortApi.streamNdjson(
      '/stream',
      { method: 'POST', signal: controller.signal },
      () => {}
    )
    controller.abort()
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
  })
})
