import type { ApiClient } from '~~/shared/api'
import type {
  ProjectDetail,
  ProjectMemberSummary,
  ProjectMembersResponse,
  ProjectPermission,
  ProjectSummary,
  UserSearchResult
} from '../model/types'

export function listProjects(api: ApiClient): Promise<ProjectSummary[]> {
  return api.request<ProjectSummary[]>('/projects')
}

export function getProject(api: ApiClient, slug: string): Promise<ProjectDetail> {
  return api.request<ProjectDetail>(`/projects/${encodeURIComponent(slug)}`)
}

export function createProject(api: ApiClient, payload: FormData): Promise<ProjectDetail> {
  return api.request<ProjectDetail>('/projects', {
    method: 'POST',
    body: payload
  })
}

export function updateProject(
  api: ApiClient,
  slug: string,
  payload: FormData
): Promise<ProjectDetail> {
  return api.request<ProjectDetail>(`/projects/${encodeURIComponent(slug)}`, {
    method: 'PATCH',
    body: payload
  })
}

export function fetchProjectCover(api: ApiClient, coverUrl: string): Promise<Blob> {
  return api.requestBlob(coverUrl)
}

export function listProjectMembers(api: ApiClient, slug: string): Promise<ProjectMembersResponse> {
  return api.request<ProjectMembersResponse>(`/projects/${encodeURIComponent(slug)}/members`)
}

export function addProjectMember(
  api: ApiClient,
  slug: string,
  payload: { nickname: string; permission: ProjectPermission }
): Promise<ProjectMemberSummary> {
  return api.request<ProjectMemberSummary>(`/projects/${encodeURIComponent(slug)}/members`, {
    method: 'POST',
    body: payload
  })
}

export function updateProjectMember(
  api: ApiClient,
  slug: string,
  userId: number,
  permission: ProjectPermission
): Promise<ProjectMemberSummary> {
  return api.request<ProjectMemberSummary>(
    `/projects/${encodeURIComponent(slug)}/members/${userId}`,
    {
      method: 'PATCH',
      body: { permission }
    }
  )
}

export async function removeProjectMember(
  api: ApiClient,
  slug: string,
  userId: number
): Promise<void> {
  await api.request<undefined>(`/projects/${encodeURIComponent(slug)}/members/${userId}`, {
    method: 'DELETE'
  })
}

export function searchUsers(api: ApiClient, query: string): Promise<UserSearchResult[]> {
  return api.request<UserSearchResult[]>(`/users/search?q=${encodeURIComponent(query)}`)
}
