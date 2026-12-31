import { onBeforeUnmount, ref, watch } from 'vue'
import { useApi } from '~~/shared/api'

export function useUserAvatar(avatarUrl: () => string | null | undefined) {
  const api = useApi()
  const objectUrl = ref<string | null>(null)
  let currentObjectUrl: string | null = null
  let generation = 0

  function release(): void {
    if (currentObjectUrl) {
      URL.revokeObjectURL(currentObjectUrl)
      currentObjectUrl = null
    }
    objectUrl.value = null
  }

  watch(
    avatarUrl,
    async (url) => {
      const token = ++generation
      release()
      if (!url) {
        return
      }
      try {
        const blob = await api.requestBlob(url)
        if (token !== generation) {
          return
        }
        currentObjectUrl = URL.createObjectURL(blob)
        objectUrl.value = currentObjectUrl
      } catch {
        if (token === generation) {
          release()
        }
      }
    },
    { immediate: true }
  )

  onBeforeUnmount(() => {
    generation += 1
    release()
  })

  return { objectUrl }
}
