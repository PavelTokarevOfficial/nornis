import { computed, ref, watch } from 'vue'
import { listProjects, type ProjectDetail, type ProjectSummary } from '~~/entities/project'
import { useRequireAuth } from '~~/features/auth'
import { ApiError, useApi } from '~~/shared/api'

export function useProjectsPage() {
  const { t } = useI18n()
  const localePath = useLocalePath()
  const api = useApi()
  const session = useRequireAuth()

  const user = computed(() => session.value?.user ?? null)
  const projects = ref<ProjectSummary[]>([])
  const loading = ref(true)
  const error = ref<string | null>(null)

  useSeoMeta({
    title: () => t('meta.appTitle')
  })

  async function loadProjects(): Promise<void> {
    if (!session.value) {
      return
    }
    loading.value = true
    error.value = null
    try {
      projects.value = await listProjects(api)
    } catch (cause) {
      if (cause instanceof ApiError && cause.code === 'network_error') {
        error.value = t('projects.errors.network')
      } else {
        error.value = t('projects.errors.load')
      }
    } finally {
      loading.value = false
    }
  }

  watch(
    session,
    (value) => {
      if (value) {
        void loadProjects()
      }
    },
    { immediate: true }
  )

  function onCreated(project: ProjectDetail): void {
    projects.value = [project, ...projects.value]
    void navigateTo(localePath(`/app/project/${project.slug}`))
  }

  return { t, user, projects, loading, error, onCreated }
}
