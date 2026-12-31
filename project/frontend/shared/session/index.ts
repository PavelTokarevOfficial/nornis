import { readonly, shallowRef, type Ref } from 'vue'

export type UserRole = 'ADMIN' | 'USER'

export interface AuthUser {
  id: number
  email: string
  nickname: string
  role: UserRole
  avatarUrl: string | null
}

export interface AuthSession {
  accessToken: string
  refreshToken: string
  user: AuthUser
}

export interface TokenPair {
  accessToken: string
  refreshToken: string
  expiresIn?: number
}

export const AUTH_STORAGE_KEY = 'nornis-auth'

const session = shallowRef<AuthSession | null>(null)
let initialized = false
let refreshInFlight: Promise<AuthSession | null> | null = null

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function isAuthUser(value: unknown): value is AuthUser {
  return (
    isRecord(value) &&
    typeof value.id === 'number' &&
    Number.isFinite(value.id) &&
    typeof value.email === 'string' &&
    value.email.length > 0 &&
    typeof value.nickname === 'string' &&
    value.nickname.length > 0 &&
    (value.role === 'ADMIN' || value.role === 'USER') &&
    (value.avatarUrl === undefined ||
      value.avatarUrl === null ||
      typeof value.avatarUrl === 'string')
  )
}

function normalizeUser(user: AuthUser): AuthUser {
  return {
    ...user,
    avatarUrl: user.avatarUrl ?? null
  }
}

function normalizeSession(session: AuthSession): AuthSession {
  return {
    ...session,
    user: normalizeUser(session.user)
  }
}

export function isAuthSession(value: unknown): value is AuthSession {
  return (
    isRecord(value) &&
    typeof value.accessToken === 'string' &&
    value.accessToken.length > 0 &&
    typeof value.refreshToken === 'string' &&
    value.refreshToken.length > 0 &&
    isAuthUser(value.user)
  )
}

export function isTokenPair(value: unknown): value is TokenPair {
  return (
    isRecord(value) &&
    typeof value.accessToken === 'string' &&
    value.accessToken.length > 0 &&
    typeof value.refreshToken === 'string' &&
    value.refreshToken.length > 0
  )
}

function storage(): Storage | null {
  if (typeof window === 'undefined') {
    return null
  }
  try {
    return window.localStorage
  } catch {
    return null
  }
}

function readStoredSession(): AuthSession | null {
  const store = storage()
  if (!store) {
    return null
  }
  try {
    const raw = store.getItem(AUTH_STORAGE_KEY)
    if (!raw) {
      return null
    }
    const parsed: unknown = JSON.parse(raw)
    if (isAuthSession(parsed)) {
      return normalizeSession(parsed)
    }
    store.removeItem(AUTH_STORAGE_KEY)
    return null
  } catch {
    try {
      store.removeItem(AUTH_STORAGE_KEY)
    } catch {
      // Storage can be unavailable in restricted browser modes.
    }
    return null
  }
}

function ensureInitialized(): void {
  if (!initialized) {
    session.value = readStoredSession()
    initialized = true
  }
}

function persistSession(next: AuthSession | null): void {
  const store = storage()
  if (!store) {
    return
  }
  try {
    if (next) {
      store.setItem(AUTH_STORAGE_KEY, JSON.stringify(next))
    } else {
      store.removeItem(AUTH_STORAGE_KEY)
    }
  } catch {
    // Keep the in-memory session even if storage is unavailable.
  }
}

export function getSession(): AuthSession | null {
  ensureInitialized()
  if (session.value === null) {
    const stored = readStoredSession()
    if (stored) {
      session.value = stored
    }
  }
  return session.value
}

export function getAccessToken(): string | null {
  return getSession()?.accessToken ?? null
}

export function useAuthSession(): Readonly<Ref<AuthSession | null>> {
  getSession()
  return readonly(session)
}

export function setSession(next: AuthSession): void {
  ensureInitialized()
  const normalized = normalizeSession(next)
  session.value = normalized
  persistSession(normalized)
}

export function updateSessionUser(user: AuthUser): void {
  const current = getSession()
  if (!current || current.user.id !== user.id) {
    return
  }
  setSession({ ...current, user })
}

export function clearSession(): void {
  ensureInitialized()
  session.value = null
  persistSession(null)
}

function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.replace(/\/+$/, '')
}

/**
 * Rotates the refresh token once, even when several API requests hit 401 at
 * the same time. The server treats reuse of a rotated token as theft and
 * revokes the whole family, so concurrent refreshes must share one request.
 */
export function refreshAuthSession(
  baseUrl: string,
  fetchFn: typeof fetch = fetch
): Promise<AuthSession | null> {
  if (refreshInFlight) {
    return refreshInFlight
  }

  const current = getSession()
  if (!current?.refreshToken) {
    return Promise.resolve(null)
  }

  refreshInFlight = (async () => {
    try {
      const response = await fetchFn(`${normalizeBaseUrl(baseUrl)}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: current.refreshToken })
      })

      if (!response.ok) {
        clearSession()
        return null
      }

      let payload: unknown
      try {
        payload = await response.json()
      } catch {
        clearSession()
        return null
      }

      if (!isTokenPair(payload)) {
        clearSession()
        return null
      }

      const next: AuthSession = {
        ...current,
        accessToken: payload.accessToken,
        refreshToken: payload.refreshToken
      }
      setSession(next)
      return next
    } catch {
      // A network failure leaves the stored session intact for a later retry.
      return null
    } finally {
      refreshInFlight = null
    }
  })()

  return refreshInFlight
}
