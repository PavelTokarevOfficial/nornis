import { computed, onMounted } from 'vue'
import { useAuthSession } from '~~/shared/session'

export function useLoginPage() {
  const { t } = useI18n()
  const localePath = useLocalePath()
  const session = useAuthSession()
  const appPath = computed(() => localePath('/app'))

  useSeoMeta({
    title: () => t('meta.loginTitle')
  })

  function onSuccess(): void {
    void navigateTo(appPath.value, { replace: true })
  }

  onMounted(() => {
    if (session.value) {
      void navigateTo(appPath.value, { replace: true })
    }
  })

  return { t, localePath, onSuccess }
}
