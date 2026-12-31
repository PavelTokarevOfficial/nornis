import { watch } from 'vue'
import { useAuthSession } from '~~/shared/session'

export function useRequireAuth() {
  const session = useAuthSession()
  const localePath = useLocalePath()

  watch(
    session,
    (value) => {
      if (!value) {
        void navigateTo(localePath('/app/login'), { replace: true })
      }
    },
    { immediate: true }
  )

  return session
}
