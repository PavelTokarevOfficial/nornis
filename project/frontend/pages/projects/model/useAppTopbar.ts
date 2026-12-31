import { computed } from 'vue'
import { useLogout } from '~~/features/auth'
import { useAuthSession } from '~~/shared/session'

export function useAppTopbar() {
  const { t } = useI18n()
  const localePath = useLocalePath()
  const session = useAuthSession()
  const { submitting: loggingOut, logout } = useLogout()
  const user = computed(() => session.value?.user ?? null)

  return { t, localePath, user, loggingOut, logout }
}
