import { onBeforeUnmount, ref, watch } from 'vue'
import { useApi } from '~~/shared/api'
import { fetchProjectCover } from '../api/project.api'

export function useProjectCover(coverUrl: () => string | null) {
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
    coverUrl,
    async (url) => {
      const token = ++generation
      release()
      if (!url) {
        return
      }
      try {
        const blob = await fetchProjectCover(api, url)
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
