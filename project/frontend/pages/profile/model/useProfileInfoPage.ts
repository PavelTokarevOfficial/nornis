import { computed } from 'vue'
import { useRequireAuth } from '~~/features/auth'

export function useProfileInfoPage() {
  const { t } = useI18n()
  const session = useRequireAuth()
  const user = computed(() => session.value?.user ?? null)

  useSeoMeta({
    title: () => t('meta.profileTitle')
  })

  return { t, user }
}
