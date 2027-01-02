import type { ApiClient } from '~~/shared/api'
import { documentImageApiPath } from '../model/image'
import type {
  CreateDocumentInput,
  DocumentDetail,
  DocumentImageInfo,
  DocumentSummary,
  MoveDocumentInput,
  UpdateDocumentInput
} from '../model/types'

function projectPath(slug: string): string {
  return `/projects/${encodeURIComponent(slug)}`
}

export function listDocuments(api: ApiClient, slug: string): Promise<DocumentSummary[]> {
  return api.request<DocumentSummary[]>(`${projectPath(slug)}/documents`)
}

export function getDocument(
  api: ApiClient,
  slug: string,
  documentId: number
): Promise<DocumentDetail> {
  return api.request<DocumentDetail>(`${projectPath(slug)}/documents/${documentId}`)
}

export function createDocument(
  api: ApiClient,
  slug: string,
  input: CreateDocumentInput
): Promise<DocumentDetail> {
  return api.request<DocumentDetail>(`${projectPath(slug)}/documents`, {
    method: 'POST',
    body: input
  })
}

export function updateDocument(
  api: ApiClient,
  slug: string,
  documentId: number,
  input: UpdateDocumentInput
): Promise<DocumentDetail> {
  return api.request<DocumentDetail>(`${projectPath(slug)}/documents/${documentId}`, {
    method: 'PATCH',
    body: input
  })
}

export function moveDocument(
  api: ApiClient,
  slug: string,
  documentId: number,
  input: MoveDocumentInput
): Promise<DocumentSummary[]> {
  return api.request<DocumentSummary[]>(`${projectPath(slug)}/documents/${documentId}/move`, {
    method: 'PATCH',
    body: input
  })
}

export async function deleteDocument(
  api: ApiClient,
  slug: string,
  documentId: number
): Promise<void> {
  await api.request<undefined>(`${projectPath(slug)}/documents/${documentId}`, {
    method: 'DELETE'
  })
}

export function uploadDocumentImage(
  api: ApiClient,
  slug: string,
  documentId: number,
  file: File
): Promise<DocumentImageInfo> {
  const payload = new FormData()
  payload.append('documentId', String(documentId))
  payload.append('file', file)
  return api.request<DocumentImageInfo>(`${projectPath(slug)}/document-images`, {
    method: 'POST',
    body: payload
  })
}

export function fetchDocumentImage(api: ApiClient, url: string): Promise<Blob> {
  return api.requestBlob(documentImageApiPath(url))
}
