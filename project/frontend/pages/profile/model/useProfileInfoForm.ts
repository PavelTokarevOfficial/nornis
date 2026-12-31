import { toTypedSchema } from '@vee-validate/zod'
import { computed, ref } from 'vue'
import { useForm } from 'vee-validate'
import { updateCurrentUser, type UpdateCurrentUserPayload } from '../api/user.api'
import { ApiError, useApi } from '~~/shared/api'
import { updateSessionUser, type AuthUser } from '~~/shared/session'
import { profileInfoSchema } from './schema'

export function useProfileInfoForm(getUser: () => AuthUser) {
  const { t } = useI18n()
  const api = useApi()
  const submitError = ref<string | null>(null)
  const successMessage = ref<string | null>(null)

  const { handleSubmit, isSubmitting, setErrors, resetForm, values } = useForm({
    validationSchema: toTypedSchema(profileInfoSchema(t, () => getUser().email)),
    initialValues: {
      nickname: getUser().nickname,
      email: getUser().email,
      currentPassword: ''
    }
  })

  const emailChanged = computed(
    () => (values.email ?? '').trim().toLowerCase() !== getUser().email.toLowerCase()
  )

  function applyServerError(cause: unknown): void {
    if (cause instanceof ApiError) {
      if (cause.code === 'nickname_taken') {
        setErrors({ nickname: t('profile.validation.nicknameTaken') })
        return
      }
      if (cause.code === 'email_taken') {
        setErrors({ email: t('profile.validation.emailTaken') })
        return
      }
      if (cause.code === 'invalid_current_password') {
        setErrors({ currentPassword: t('profile.validation.currentPasswordInvalid') })
        return
      }
      if (cause.code === 'network_error') {
        submitError.value = t('profile.errors.network')
        return
      }
      if (cause.code === 'validation_failed') {
        submitError.value = t('profile.errors.validation')
        return
      }
    }
    submitError.value = t('profile.errors.generic')
  }

  const submit = handleSubmit(async (formValues) => {
    submitError.value = null
    successMessage.value = null
    const currentUser = getUser()
    const email = formValues.email.trim()
    const payload: UpdateCurrentUserPayload = {
      nickname: formValues.nickname.trim(),
      email
    }
    if (email.toLowerCase() !== currentUser.email.toLowerCase()) {
      payload.currentPassword = formValues.currentPassword
    }

    try {
      const updated = await updateCurrentUser(api, payload)
      updateSessionUser(updated)
      resetForm({
        values: {
          nickname: updated.nickname,
          email: updated.email,
          currentPassword: ''
        }
      })
      successMessage.value = t('profile.info.saved')
    } catch (cause) {
      applyServerError(cause)
    }
  })

  return { t, submitError, successMessage, isSubmitting, emailChanged, submit }
}
