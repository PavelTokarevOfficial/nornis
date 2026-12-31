export const AVATAR_ACCEPT = 'image/*'
export const MAX_AVATAR_BYTES = 10 * 1024 * 1024
export const AVATAR_OUTPUT_SIZE = 512

export type AvatarValidationError = 'invalid_type' | 'too_large'

export function validateAvatarFile(file: File): AvatarValidationError | null {
  if (!file.type.startsWith('image/') || file.size === 0) {
    return 'invalid_type'
  }
  if (file.size > MAX_AVATAR_BYTES) {
    return 'too_large'
  }
  return null
}

export function createScaledAvatarFile(source: HTMLCanvasElement): Promise<File> {
  return new Promise((resolve, reject) => {
    const size = Math.min(AVATAR_OUTPUT_SIZE, source.width || AVATAR_OUTPUT_SIZE)
    if (size <= 0) {
      reject(new Error('Empty avatar canvas'))
      return
    }

    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const context = canvas.getContext('2d')
    if (!context) {
      reject(new Error('Canvas is unavailable'))
      return
    }

    context.drawImage(source, 0, 0, size, size)
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Could not encode avatar'))
        return
      }
      resolve(new File([blob], 'avatar.png', { type: 'image/png' }))
    }, 'image/png')
  })
}
