import { toTypedSchema } from '@vee-validate/zod'
import { computed, ref, watch } from 'vue'
import { useForm } from 'vee-validate'
import { updateProject, validateCoverFile, type ProjectDetail } from '~~/entities/project'
import { ApiError, useApi } from '~~/shared/api'
import { projectSettingsSchema } from './schema'

export function useProjectSettingsForm(
  project: ProjectDetail,
  onUpdated: (project: ProjectDetail) => void
) {
  const { t } = useI18n()
  const api = useApi()
  const cover = ref<File | null>(null)
  const submitError = ref<string | null>(null)

  const { handleSubmit, isSubmitting, setErrors } = useForm({
    validationSchema: toTypedSchema(projectSettingsSchema(t)),
    initialValues: {
      title: project.title,
      description: project.description,
      visibility: project.visibility,
      slug: project.slug
    }
  })

  const coverError = computed(() => {
    if (!cover.value) {
      return null
    }
    const code = validateCoverFile(cover.value)
    return code ? t(`projects.cover.errors.${code}`) : null
  })

  watch(cover, () => {
    submitError.value = null
  })

  function applyServerError(cause: unknown): void {
    if (cause instanceof ApiError) {
      if (cause.code === 'slug_taken') {
        setErrors({ slug: t('projects.validation.slugTaken') })
        return
      }
      if (cause.code === 'invalid_slug') {
        setErrors({ slug: t('projects.validation.slugInvalid') })
        return
      }
      if (cause.code === 'network_error') {
        submitError.value = t('projects.errors.network')
        return
      }
      if (cause.code === 'cover_too_large' || cause.code === 'payload_too_large') {
        submitError.value = t('projects.cover.errors.too_large')
        return
      }
      if (cause.code === 'validation_failed' || cause.code === 'invalid_cover_type') {
        submitError.value = t('projects.errors.validation')
        return
      }
    }
    submitError.value = t('projects.errors.generic')
  }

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
    payload.append('slug', values.slug)
    if (cover.value) {
      payload.append('cover', cover.value)
    }

    try {
      const updated = await updateProject(api, project.slug, payload)
      cover.value = null
      onUpdated(updated)
    } catch (cause) {
      applyServerError(cause)
    }
  })

  return { t, cover, submitError, isSubmitting, coverError, submit }
}
