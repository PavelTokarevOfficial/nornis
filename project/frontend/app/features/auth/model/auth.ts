import { ApiError, type ApiClient } from '@/shared/api'
import {
  clearSession,
  getSession,
  isAuthSession,
  setSession,
  type AuthSession
} from '@/shared/auth'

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
    role: 'ADMIN' | 'USER'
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
    user: response.user
  }
  setSession(session)
  return session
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
