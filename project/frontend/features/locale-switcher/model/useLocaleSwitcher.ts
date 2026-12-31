import { computed } from 'vue'

export function useLocaleSwitcher() {
  const { locale, locales } = useI18n()
  const switchLocalePath = useSwitchLocalePath()

  const localeItems = computed(() =>
    locales.value.map((item) => {
      const code = typeof item === 'string' ? item : item.code
      return { code, label: code.toUpperCase() }
    })
  )

  return { locale, localeItems, switchLocalePath }
}
