import { ApiError, type ApiClient } from '~~/shared/api'
import { isAuthUser, type AuthUser } from '~~/shared/session'

export interface UpdateCurrentUserPayload {
  nickname?: string
  email?: string
  currentPassword?: string
  password?: string
}

function parseUser(response: unknown): AuthUser {
  if (!isAuthUser(response)) {
    throw new ApiError(502, 'invalid_response', 'Invalid server response')
  }

  return {
    ...response,
    avatarUrl: response.avatarUrl ?? null
  }
}

export async function updateCurrentUser(
  api: ApiClient,
  payload: UpdateCurrentUserPayload
): Promise<AuthUser> {
  const response = await api.request<unknown>('/users/me', {
    method: 'PATCH',
    body: payload
  })
  return parseUser(response)
}

export async function uploadUserAvatar(api: ApiClient, file: File): Promise<AuthUser> {
  const payload = new FormData()
  payload.append('avatar', file)
  const response = await api.request<unknown>('/users/me/avatar', {
    method: 'PUT',
    body: payload
  })
  return parseUser(response)
}

