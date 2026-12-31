export const DOCUMENT_IMAGE_ACCEPT = 'image/png,image/jpeg,image/webp,image/gif'
export const MAX_DOCUMENT_IMAGE_BYTES = 5 * 1024 * 1024
export const DOCUMENT_IMAGE_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif'
] as const

export type DocumentImageValidationError = 'invalid_type' | 'too_large'

export function validateDocumentImageFile(file: File): DocumentImageValidationError | null {
  if (file.size === 0 || !(DOCUMENT_IMAGE_MIME_TYPES as readonly string[]).includes(file.type)) {
    return 'invalid_type'
  }
  if (file.size > MAX_DOCUMENT_IMAGE_BYTES) {
    return 'too_large'
  }
  return null
}

export function isDocumentImageUrl(url: string): boolean {
  return /^\/api\/document-images\/\d+(?:[?#].*)?$/.test(url)
}

export function documentImageApiPath(url: string): string {
  return url.startsWith('/api/') ? url.slice(4) : url
}
