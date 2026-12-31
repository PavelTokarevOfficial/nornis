import { computed } from 'vue'
import { useLogout } from '~~/features/auth'
import { useAppTheme } from '~~/features/theme-switcher'
import { useAuthSession } from '~~/shared/session'

export function useProjectShell() {
  const { t, locale } = useI18n()
  const localePath = useLocalePath()
  const switchLocalePath = useSwitchLocalePath()
  const session = useAuthSession()
  const { isDark, setTheme } = useAppTheme()
  const { submitting: loggingOut, logout } = useLogout()
  const user = computed(() => session.value?.user ?? null)

  async function changeLocale(value: unknown): Promise<void> {
    if (value !== 'ru' && value !== 'en') {
      return
    }
    if (locale.value === value) {
      return
    }
    const target = switchLocalePath(value)
    if (target) {
      await navigateTo(target)
    }
  }

  function selectTheme(value: unknown): void {
    if (value === 'light' || value === 'dark') {
      setTheme(value)
    }
  }

  return { t, locale, localePath, user, isDark, loggingOut, changeLocale, selectTheme, logout }
}
