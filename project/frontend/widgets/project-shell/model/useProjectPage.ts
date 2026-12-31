import { computed, ref, watch } from 'vue'
import { getProject, type ProjectDetail } from '~~/entities/project'
import { useRequireAuth } from '~~/features/auth'
import { ApiError, useApi } from '~~/shared/api'

export function useProjectPage(options: { requireOwner?: boolean } = {}) {
  const { t } = useI18n()
  const route = useRoute()
  const localePath = useLocalePath()
  const api = useApi()
  const session = useRequireAuth()

  const slug = computed(() => String(route.params.slug))
  const project = ref<ProjectDetail | null>(null)
  const loading = ref(true)
  const notFound = ref(false)
  const error = ref<string | null>(null)

  async function loadProject(): Promise<void> {
    if (!session.value) {
      return
    }
    loading.value = true
    notFound.value = false
    error.value = null
    project.value = null
    try {
      const loaded = await getProject(api, slug.value)
      if (options.requireOwner && !loaded.isOwner) {
        await navigateTo(localePath(`/app/project/${loaded.slug}`), { replace: true })
        return
      }
      project.value = loaded
    } catch (cause) {
      if (cause instanceof ApiError && cause.code === 'project_not_found') {
        notFound.value = true
      } else if (cause instanceof ApiError && cause.code === 'network_error') {
        error.value = t('projects.errors.network')
      } else {
        error.value = t('projects.errors.load')
      }
    } finally {
      loading.value = false
    }
  }

  watch(
    [session, slug],
    ([value]) => {
      if (value) {
        void loadProject()
      }
    },
    { immediate: true }
  )

  return { t, session, slug, project, loading, notFound, error, loadProject }
}
