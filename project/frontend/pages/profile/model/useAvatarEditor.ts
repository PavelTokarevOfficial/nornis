import { onBeforeUnmount, ref } from 'vue'
import { uploadUserAvatar } from '../api/user.api'
import { createScaledAvatarFile, validateAvatarFile } from './avatar'
import { ApiError, useApi } from '~~/shared/api'
import { updateSessionUser } from '~~/shared/session'

export function useAvatarEditor() {
  const { t } = useI18n()
  const api = useApi()
  const dialogOpen = ref(false)
  const sourceUrl = ref<string | null>(null)
  const saving = ref(false)
  const error = ref<string | null>(null)
  const successMessage = ref<string | null>(null)

  function releaseSource(): void {
    if (sourceUrl.value) {
      URL.revokeObjectURL(sourceUrl.value)
      sourceUrl.value = null
    }
  }

  function closeDialog(): void {
    releaseSource()
    dialogOpen.value = false
    error.value = null
  }

  function onOpenChange(value: boolean): void {
    if (!value && saving.value) {
      return
    }
    if (!value) {
      closeDialog()
      return
    }
    dialogOpen.value = true
  }

  function onFileChange(event: Event): void {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0] ?? null
    input.value = ''
    successMessage.value = null
    if (!file) {
      return
    }

    const code = validateAvatarFile(file)
    if (code) {
      error.value = t(`profile.avatar.errors.${code}`)
      return
    }

    error.value = null
    releaseSource()
    sourceUrl.value = URL.createObjectURL(file)
    dialogOpen.value = true
  }

  function applyUploadError(cause: unknown): void {
    if (cause instanceof ApiError) {
      if (cause.code === 'payload_too_large') {
        error.value = t('profile.avatar.errors.too_large')
        return
      }
      if (cause.code === 'invalid_avatar_type') {
        error.value = t('profile.avatar.errors.invalid_type')
        return
      }
      if (cause.code === 'network_error') {
        error.value = t('profile.avatar.errors.network')
        return
      }
      if (cause.code === 'validation_failed') {
        error.value = t('profile.avatar.errors.validation')
        return
      }
    }
    error.value = t('profile.avatar.errors.generic')
  }

  async function confirm(canvas: HTMLCanvasElement): Promise<void> {
    if (saving.value) {
      return
    }
    error.value = null
    successMessage.value = null
    saving.value = true
    try {
      let file: File
      try {
        file = await createScaledAvatarFile(canvas)
      } catch {
        error.value = t('profile.avatar.errors.crop')
        return
      }

      try {
        const updated = await uploadUserAvatar(api, file)
        updateSessionUser(updated)
        closeDialog()
        successMessage.value = t('profile.avatar.saved')
      } catch (cause) {
        applyUploadError(cause)
      }
    } finally {
      saving.value = false
    }
  }

  onBeforeUnmount(releaseSource)

  return {
    t,
    dialogOpen,
    sourceUrl,
    saving,
    error,
    successMessage,
    onOpenChange,
    onFileChange,
    confirm
  }
}
