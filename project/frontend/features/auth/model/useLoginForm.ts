import { ref } from 'vue'
import { ApiError, useApi } from '~~/shared/api'
import { login } from './auth'

export function useLoginForm(onSuccess: () => void) {
  const { t } = useI18n()
  const api = useApi()

  // Temporary development convenience: prefill the seeded admin account.
  const email = ref('admin@gmail.com')
  const password = ref('admin')
  const error = ref<string | null>(null)
  const submitting = ref(false)

  function validate(): string | null {
    if (!email.value.trim() || !password.value) {
      return t('auth.errors.required')
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim())) {
      return t('auth.errors.invalidEmail')
    }
    return null
  }

  function errorMessage(cause: unknown): string {
    if (cause instanceof ApiError) {
      if (cause.code === 'invalid_credentials') {
        return t('auth.errors.invalidCredentials')
      }
      if (cause.code === 'validation_failed') {
        return t('auth.errors.validation')
      }
      if (cause.code === 'network_error') {
        return t('auth.errors.network')
      }
    }
    return t('auth.errors.generic')
  }

  async function submit(): Promise<void> {
    if (submitting.value) {
      return
    }
    const validationError = validate()
    if (validationError) {
      error.value = validationError
      return
    }

    submitting.value = true
    error.value = null
    try {
      await login(api, {
        email: email.value.trim(),
        password: password.value
      })
      onSuccess()
    } catch (cause) {
      error.value = errorMessage(cause)
    } finally {
      submitting.value = false
    }
  }

  return { t, email, password, error, submitting, submit }
}
