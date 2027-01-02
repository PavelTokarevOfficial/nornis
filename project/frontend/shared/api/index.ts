import { clearSession, getSession, refreshAuthSession } from '~~/shared/session'

export interface ApiRequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown
  retryOnUnauthorized?: boolean
}

export interface ApiClient {
  request<T>(path: string, options?: ApiRequestOptions): Promise<T>
  requestBlob(path: string, options?: ApiRequestOptions): Promise<Blob>
  streamNdjson<T>(
    path: string,
    options: ApiRequestOptions,
    onEvent: (event: T) => void | Promise<void>
  ): Promise<void>
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly details?: unknown

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
  }
}

function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.replace(/\/+$/, '')
}

function normalizePath(path: string): string {
  return path.startsWith('/') ? path : `/${path}`
}

function isRefreshExcludedPath(path: string): boolean {
  const normalized = normalizePath(path)
  return normalized === '/auth/login' || normalized === '/auth/refresh'
}

async function parseApiError(response: Response): Promise<ApiError> {
  let body: unknown
  try {
    body = await response.json()
  } catch {
    body = null
  }

  const record =
    typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : null
  const code = typeof record?.errorCode === 'string' ? record.errorCode : 'request_failed'
  const message =
    typeof record?.message === 'string' && record.message.length > 0
      ? record.message
      : response.statusText || 'Request failed'

  return new ApiError(response.status, code, message, record?.details)
}

function serializeBody(body: unknown, headers: Headers): BodyInit | undefined {
  if (body === undefined) {
    return undefined
  }
  if (
    typeof body === 'string' ||
    body instanceof FormData ||
    body instanceof Blob ||
    body instanceof ArrayBuffer ||
    body instanceof URLSearchParams
  ) {
    return body
  }
  if (!headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  return JSON.stringify(body)
}

export function createApiClient(config: { baseUrl: string; fetchFn?: typeof fetch }): ApiClient {
  const baseUrl = normalizeBaseUrl(config.baseUrl)
  const fetchFn = config.fetchFn ?? fetch

  async function execute(
    path: string,
    options: ApiRequestOptions = {},
    canRetry = true
  ): Promise<Response> {
    const { body, headers: initialHeaders, retryOnUnauthorized = true, ...init } = options
    const headers = new Headers(initialHeaders)
    const session = getSession()

    if (session && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${session.accessToken}`)
    }

    let response: Response
    try {
      response = await fetchFn(`${baseUrl}${normalizePath(path)}`, {
        ...init,
        headers,
        body: serializeBody(body, headers)
      })
    } catch (cause) {
      if (init.signal?.aborted) {
        throw cause
      }
      throw new ApiError(0, 'network_error', 'Network request failed')
    }

    if (
      response.status === 401 &&
      canRetry &&
      retryOnUnauthorized &&
      session?.refreshToken &&
      !isRefreshExcludedPath(path)
    ) {
      const refreshed = await refreshAuthSession(baseUrl, fetchFn)
      if (refreshed) {
        return execute(path, options, false)
      }
    }

    if (!response.ok) {
      const error = await parseApiError(response)
      if (response.status === 401 && session && !isRefreshExcludedPath(path) && !canRetry) {
        clearSession()
      }
      throw error
    }

    return response
  }

  async function request<T>(path: string, options?: ApiRequestOptions): Promise<T> {
    const response = await execute(path, options)
    if (response.status === 204) {
      return undefined as T
    }
    try {
      return (await response.json()) as T
    } catch {
      return undefined as T
    }
  }

  async function requestBlob(path: string, options?: ApiRequestOptions): Promise<Blob> {
    const response = await execute(path, options)
    return response.blob()
  }

  async function streamNdjson<T>(
    path: string,
    options: ApiRequestOptions,
    onEvent: (event: T) => void | Promise<void>
  ): Promise<void> {
    const response = await execute(path, options)
    const reader = response.body?.getReader()
    if (!reader) {
      throw new ApiError(0, 'stream_error', 'Response stream is not readable')
    }
    const decoder = new TextDecoder()
    let buffer = ''

    async function dispatchLine(line: string): Promise<void> {
      const trimmed = line.trim()
      if (trimmed.length === 0) {
        return
      }
      let event: T
      try {
        event = JSON.parse(trimmed) as T
      } catch {
        throw new ApiError(0, 'stream_error', 'Invalid stream event')
      }
      await onEvent(event)
    }

    try {
      while (true) {
        const { done, value } = await reader.read()
        if (done) {
          break
        }
        buffer += decoder.decode(value, { stream: true })
        let newlineIndex = buffer.indexOf('\n')
        while (newlineIndex !== -1) {
          const line = buffer.slice(0, newlineIndex).replace(/\r$/, '')
          buffer = buffer.slice(newlineIndex + 1)
          await dispatchLine(line)
          newlineIndex = buffer.indexOf('\n')
        }
      }
      buffer += decoder.decode()
      if (buffer.length > 0) {
        await dispatchLine(buffer)
      }
    } catch (cause) {
      if (options.signal?.aborted || cause instanceof ApiError) {
        throw cause
      }
      throw new ApiError(0, 'stream_error', 'Response stream interrupted')
    } finally {
      reader.releaseLock()
    }
  }

  return { request, requestBlob, streamNdjson }
}

export function useApi(): ApiClient {
  const config = useRuntimeConfig()
  return createApiClient({ baseUrl: config.public.apiBase })
}
