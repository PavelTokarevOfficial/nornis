import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, type ApiClient } from '~~/shared/api'
import { AUTH_STORAGE_KEY, clearSession, getSession, setSession } from '~~/shared/session'
import { login, logout, syncCurrentUser } from '~~/features/auth'

const SESSION = {
  accessToken: 'access-1',
  refreshToken: 'refresh-1',
  user: { id: 7, email: 'user@gmail.com', nickname: 'user', role: 'USER' as const, avatarUrl: null }
}

function createApiMock() {
  return {
    request: vi.fn()
  } as unknown as ApiClient & { request: ReturnType<typeof vi.fn> }
}

describe('features/auth actions', () => {
  beforeEach(() => {
    localStorage.clear()
    clearSession()
  })

  it('logs in, stores the session and returns it', async () => {
    const api = createApiMock()
    api.request.mockResolvedValue({
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
      expiresIn: 900,
      user: SESSION.user
    })

    const result = await login(api, {
      email: 'user@gmail.com',
      password: 'secret'
    })

    expect(result).toEqual(SESSION)
    expect(getSession()).toEqual(SESSION)
    expect(JSON.parse(localStorage.getItem(AUTH_STORAGE_KEY) ?? 'null')).toEqual(SESSION)
    expect(api.request).toHaveBeenCalledWith('/auth/login', {
      method: 'POST',
      body: { email: 'user@gmail.com', password: 'secret' },
      retryOnUnauthorized: false
    })
  })

  it('does not store a session when login fails', async () => {
    const api = createApiMock()
    api.request.mockRejectedValue(
      new ApiError(401, 'invalid_credentials', 'Invalid email or password')
    )

    await expect(login(api, { email: 'user@gmail.com', password: 'wrong' })).rejects.toMatchObject({
      code: 'invalid_credentials'
    })
    expect(getSession()).toBeNull()
    expect(localStorage.getItem(AUTH_STORAGE_KEY)).toBeNull()
  })

  it('rejects a malformed login response', async () => {
    const api = createApiMock()
    api.request.mockResolvedValue({ accessToken: 'only-one' })

    await expect(login(api, { email: 'user@gmail.com', password: 'secret' })).rejects.toMatchObject(
      { code: 'invalid_response', status: 502 }
    )
    expect(getSession()).toBeNull()
  })

  it('syncs the cached user with /auth/me while keeping tokens intact', async () => {
    setSession(SESSION)
    const api = createApiMock()
    const updatedUser = { ...SESSION.user, nickname: 'admin_name' }
    api.request.mockResolvedValue(updatedUser)

    const result = await syncCurrentUser(api)

    expect(result).toEqual(updatedUser)
    expect(api.request).toHaveBeenCalledWith('/auth/me')
    expect(getSession()).toEqual({ ...SESSION, user: updatedUser })
    expect(JSON.parse(localStorage.getItem(AUTH_STORAGE_KEY) ?? 'null')).toEqual({
      ...SESSION,
      user: updatedUser
    })
  })

  it('does not call /auth/me without a session', async () => {
    const api = createApiMock()

    await expect(syncCurrentUser(api)).resolves.toBeNull()
    expect(api.request).not.toHaveBeenCalled()
  })

  it('rejects a malformed /auth/me response and keeps the cached user', async () => {
    setSession(SESSION)
    const api = createApiMock()
    api.request.mockResolvedValue({ id: 7, nickname: '' })

    await expect(syncCurrentUser(api)).rejects.toMatchObject({
      code: 'invalid_response',
      status: 502
    })
    expect(getSession()).toEqual(SESSION)
  })

  it('does not overwrite a session replaced while /auth/me is in flight', async () => {
    setSession(SESSION)
    const api = createApiMock()
    const otherSession = {
      ...SESSION,
      accessToken: 'access-2',
      refreshToken: 'refresh-2',
      user: { ...SESSION.user, id: 8, nickname: 'other' }
    }
    api.request.mockImplementation(async () => {
      setSession(otherSession)
      return { ...SESSION.user, nickname: 'admin_name' }
    })

    await expect(syncCurrentUser(api)).resolves.toBeNull()
    expect(getSession()).toEqual(otherSession)
  })

  it('logs out through the API, revoking the refresh family and clearing the session', async () => {
    setSession(SESSION)
    const api = createApiMock()
    api.request.mockResolvedValue(undefined)

    await logout(api)

    expect(api.request).toHaveBeenCalledWith('/auth/logout', {
      method: 'POST',
      body: { refreshToken: 'refresh-1' },
      retryOnUnauthorized: false
    })
    expect(getSession()).toBeNull()
    expect(localStorage.getItem(AUTH_STORAGE_KEY)).toBeNull()
  })

  it('clears the local session even when the logout request fails', async () => {
    setSession(SESSION)
    const api = createApiMock()
    api.request.mockRejectedValue(new ApiError(0, 'network_error', 'Network request failed'))

    await expect(logout(api)).resolves.toBeUndefined()

    expect(getSession()).toBeNull()
    expect(localStorage.getItem(AUTH_STORAGE_KEY)).toBeNull()
  })
})
