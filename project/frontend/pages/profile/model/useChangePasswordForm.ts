import { toTypedSchema } from '@vee-validate/zod'
import { ref } from 'vue'
import { useForm } from 'vee-validate'
import { updateCurrentUser } from '../api/user.api'
import { ApiError, useApi } from '~~/shared/api'
import { updateSessionUser } from '~~/shared/session'
import { changePasswordSchema } from './schema'

export function useChangePasswordForm() {
  const { t } = useI18n()
  const api = useApi()
  const submitError = ref<string | null>(null)
  const successMessage = ref<string | null>(null)

  const { handleSubmit, isSubmitting, resetForm } = useForm({
    validationSchema: toTypedSchema(changePasswordSchema(t)),
    initialValues: {
      password: '',
      confirmPassword: ''
    }
  })

  const submit = handleSubmit(async (values) => {
    submitError.value = null
    successMessage.value = null
    try {
      const updated = await updateCurrentUser(api, { password: values.password })
      updateSessionUser(updated)
      resetForm()
      successMessage.value = t('profile.password.saved')
    } catch (cause) {
      if (cause instanceof ApiError) {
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
  })

  return { t, submitError, successMessage, isSubmitting, submit }
}
