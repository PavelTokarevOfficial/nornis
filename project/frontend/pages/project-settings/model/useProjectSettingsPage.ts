import type { ProjectDetail } from '~~/entities/project'
import { useProjectPage } from '~~/widgets/project-shell'

export function useProjectSettingsPage() {
  const { t } = useI18n()
  const localePath = useLocalePath()
  const page = useProjectPage({ requireOwner: true })

  useSeoMeta({
    title: () => t('meta.projectSettingsTitle')
  })

  function onUpdated(updated: ProjectDetail): void {
    page.project.value = updated
    if (updated.slug !== page.slug.value) {
      void navigateTo(localePath(`/app/project/${updated.slug}/settings`), { replace: true })
    }
  }

  return { ...page, t, onUpdated }
}
