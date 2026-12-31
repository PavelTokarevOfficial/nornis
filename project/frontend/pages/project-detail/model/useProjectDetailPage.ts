import { useProjectPage } from '~~/widgets/project-shell'

export function useProjectDetailPage() {
  const page = useProjectPage()

  useSeoMeta({
    title: () => page.project.value?.title ?? page.t('meta.projectTitle')
  })

  return page
}
