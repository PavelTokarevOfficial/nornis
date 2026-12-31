import { toTypedSchema } from '@vee-validate/zod'
import { computed, ref, watch } from 'vue'
import { useForm } from 'vee-validate'
import { createProject, validateCoverFile, type ProjectDetail } from '~~/entities/project'
import { ApiError, useApi } from '~~/shared/api'
import { createProjectSchema } from './schema'

export function useCreateProject(onCreated: (project: ProjectDetail) => void) {
  const { t } = useI18n()
  const api = useApi()
  const open = ref(false)
  const cover = ref<File | null>(null)
  const submitError = ref<string | null>(null)

  const { handleSubmit, resetForm, isSubmitting } = useForm({
    validationSchema: toTypedSchema(createProjectSchema(t)),
    initialValues: {
      title: '',
      description: '',
      visibility: 'PUBLIC'
    }
  })

  const coverError = computed(() => {
    if (!cover.value) {
      return null
    }
    const code = validateCoverFile(cover.value)
    return code ? t(`projects.cover.errors.${code}`) : null
  })

  function errorMessage(cause: unknown): string {
    if (cause instanceof ApiError) {
      if (cause.code === 'network_error') {
        return t('projects.errors.network')
      }
      if (cause.code === 'validation_failed' || cause.code === 'invalid_cover_type') {
        return t('projects.errors.validation')
      }
      if (cause.code === 'cover_too_large' || cause.code === 'payload_too_large') {
        return t('projects.cover.errors.too_large')
      }
    }
    return t('projects.errors.generic')
  }

  watch(cover, () => {
    submitError.value = null
  })

  watch(open, (value) => {
    if (!value) {
      cover.value = null
      submitError.value = null
      resetForm()
    }
  })

  const submit = handleSubmit(async (values) => {
    submitError.value = null
    if (coverError.value) {
      submitError.value = coverError.value
      return
    }

    const payload = new FormData()
    payload.append('title', values.title)
    payload.append('description', values.description ?? '')
    payload.append('visibility', values.visibility)
    if (cover.value) {
      payload.append('cover', cover.value)
    }

    try {
      const project = await createProject(api, payload)
      open.value = false
      onCreated(project)
    } catch (cause) {
      submitError.value = errorMessage(cause)
    }
  })

  return { t, open, cover, submitError, isSubmitting, coverError, submit }
}
