import { useProjectPage } from '~~/widgets/project-shell'

export function useProjectMembersPage() {
  const { t } = useI18n()
  const page = useProjectPage({ requireOwner: true })

  useSeoMeta({
    title: () => t('meta.projectMembersTitle')
  })

  return { ...page, t }
}
