export function useLandingPage() {
  const { t, tm, rt } = useI18n()
  const localePath = useLocalePath()

  useSeoMeta({
    title: () => t('meta.landingTitle'),
    description: () => t('landing.subtitle')
  })

  return { t, tm, rt, localePath }
}
