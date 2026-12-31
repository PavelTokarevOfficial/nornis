import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  AUTH_STORAGE_KEY,
  clearSession,
  getAccessToken,
  getSession,
  isAuthSession,
  refreshAuthSession,
  setSession,
  useAuthSession,
  type AuthSession
} from '~~/shared/session'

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

describe('shared/session session', () => {
  beforeEach(() => {
    clearSession()
    localStorage.clear()
  })

  afterEach(() => {
    clearSession()
    localStorage.clear()
  })

  it('reads a valid persisted session on first access', () => {
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(SESSION))

    expect(getSession()).toEqual(SESSION)
    expect(getAccessToken()).toBe('access-1')
  })

  it('upgrades legacy stored sessions without avatarUrl', () => {
    const legacy = {
      ...SESSION,
      user: { id: 1, email: 'user@gmail.com', nickname: 'user', role: 'USER' }
    }
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(legacy))

    expect(getSession()).toEqual(SESSION)
  })

  it('rejects invalid session shapes', () => {
    expect(isAuthSession(SESSION)).toBe(true)
    expect(isAuthSession({ ...SESSION, user: { ...SESSION.user, role: 'ROOT' } })).toBe(false)
    expect(isAuthSession({ ...SESSION, accessToken: '' })).toBe(false)
    expect(isAuthSession({ ...SESSION, refreshToken: 42 })).toBe(false)
    expect(isAuthSession(null)).toBe(false)
  })

  it('persists and clears the session and exposes reactive state', () => {
    const reactiveSession = useAuthSession()
    expect(reactiveSession.value).toBeNull()

    setSession(SESSION)

    expect(getSession()).toEqual(SESSION)
    expect(reactiveSession.value).toEqual(SESSION)
    expect(getAccessToken()).toBe('access-1')
    expect(JSON.parse(localStorage.getItem(AUTH_STORAGE_KEY) ?? 'null')).toEqual(SESSION)

    clearSession()

    expect(getSession()).toBeNull()
    expect(reactiveSession.value).toBeNull()
    expect(localStorage.getItem(AUTH_STORAGE_KEY)).toBeNull()
  })

  it('rotates the session once for concurrent refreshes and keeps the user', async () => {
    setSession(SESSION)
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      jsonResponse({
        accessToken: 'access-2',
        refreshToken: 'refresh-2',
        expiresIn: 900
      })
    )

    const [first, second] = await Promise.all([
      refreshAuthSession(BASE_URL, fetchMock as unknown as typeof fetch),
      refreshAuthSession(BASE_URL, fetchMock as unknown as typeof fetch)
    ])

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0]?.[0]).toBe(`${BASE_URL}/auth/refresh`)
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit
    expect(init.method).toBe('POST')
    expect(JSON.parse(String(init.body))).toEqual({ refreshToken: 'refresh-1' })

    const expected = { ...SESSION, accessToken: 'access-2', refreshToken: 'refresh-2' }
    expect(first).toEqual(expected)
    expect(second).toEqual(expected)
    expect(getSession()).toEqual(expected)
    expect(JSON.parse(localStorage.getItem(AUTH_STORAGE_KEY) ?? 'null')).toEqual(expected)
  })

  it('clears the session when refresh is rejected', async () => {
    setSession(SESSION)
    const fetchMock = vi.fn(async () => jsonResponse({ errorCode: 'unauthorized' }, 401))

    const result = await refreshAuthSession(BASE_URL, fetchMock as unknown as typeof fetch)

    expect(result).toBeNull()
    expect(getSession()).toBeNull()
    expect(localStorage.getItem(AUTH_STORAGE_KEY)).toBeNull()
  })

  it('clears the session when refresh returns a malformed payload', async () => {
    setSession(SESSION)
    const fetchMock = vi.fn(async () => jsonResponse({ accessToken: 'only-one' }))

    const result = await refreshAuthSession(BASE_URL, fetchMock as unknown as typeof fetch)

    expect(result).toBeNull()
    expect(getSession()).toBeNull()
  })

  it('keeps the session on a refresh network failure', async () => {
    setSession(SESSION)
    const fetchMock = vi.fn(async () => {
      throw new TypeError('offline')
    })

    const result = await refreshAuthSession(BASE_URL, fetchMock as unknown as typeof fetch)

    expect(result).toBeNull()
    expect(getSession()).toEqual(SESSION)
  })
})
