export const MAX_COVER_BYTES = 10 * 1024 * 1024
export const COVER_ACCEPT = 'image/jpeg,image/png,image/webp'
const COVER_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

export type CoverValidationError = 'invalid_type' | 'too_large'

export function validateCoverFile(file: File): CoverValidationError | null {
  if (!COVER_TYPES.has(file.type) || file.size === 0) {
    return 'invalid_type'
  }
  if (file.size > MAX_COVER_BYTES) {
    return 'too_large'
  }
  return null
}
