import { ApiError, type ApiClient } from '~~/shared/api'
import {
  clearSession,
  getSession,
  isAuthSession,
  isAuthUser,
  setSession,
  type AuthSession,
  type AuthUser
} from '~~/shared/session'

export interface LoginCredentials {
  email: string
  password: string
}

interface LoginResponse {
  accessToken: string
  refreshToken: string
  expiresIn?: number
  user: {
    id: number
    email: string
    nickname: string
    role: 'ADMIN' | 'USER'
    avatarUrl?: string | null
  }
}

function isLoginResponse(value: unknown): value is LoginResponse {
  return isAuthSession({
    ...(typeof value === 'object' && value !== null ? value : {}),
    user: typeof value === 'object' && value !== null && 'user' in value ? value.user : undefined
  })
}

export async function login(api: ApiClient, credentials: LoginCredentials): Promise<AuthSession> {
  const response = await api.request<LoginResponse>('/auth/login', {
    method: 'POST',
    body: credentials,
    retryOnUnauthorized: false
  })

  if (!isLoginResponse(response)) {
    throw new ApiError(502, 'invalid_response', 'Invalid server response')
  }

  const session: AuthSession = {
    accessToken: response.accessToken,
    refreshToken: response.refreshToken,
    user: {
      ...response.user,
      avatarUrl: response.user.avatarUrl ?? null
    }
  }
  setSession(session)
  return session
}

export async function syncCurrentUser(api: ApiClient): Promise<AuthUser | null> {
  const current = getSession()
  if (!current) {
    return null
  }

  const response = await api.request<unknown>('/auth/me')
  if (!isAuthUser(response)) {
    throw new ApiError(502, 'invalid_response', 'Invalid server response')
  }

  const latest = getSession()
  if (!latest || latest.user.id !== response.id) {
    return null
  }

  const user: AuthUser = {
    ...response,
    avatarUrl: response.avatarUrl ?? null
  }
  setSession({ ...latest, user })
  return user
}

export async function logout(api: ApiClient): Promise<void> {
  const session = getSession()
  try {
    if (session?.refreshToken) {
      await api.request('/auth/logout', {
        method: 'POST',
        body: { refreshToken: session.refreshToken },
        retryOnUnauthorized: false
      })
    }
  } catch {
    // The local session is cleared even if the server cannot be reached.
  } finally {
    clearSession()
  }
}
