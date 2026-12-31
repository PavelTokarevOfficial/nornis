import { computed } from 'vue'

export function useProfileShell() {
  const { t } = useI18n()
  const localePath = useLocalePath()
  const route = useRoute()
  const infoPath = computed(() => localePath('/app/profile/info'))
  const isInfoActive = computed(() => route.path === infoPath.value)

  return { t, infoPath, isInfoActive }
}
