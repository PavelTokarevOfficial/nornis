import { onBeforeUnmount, ref, watch } from 'vue'

export function useCoverPreview(source: () => File | null) {
  const previewUrl = ref<string | null>(null)
  let currentPreviewUrl: string | null = null

  function releasePreview(): void {
    if (currentPreviewUrl) {
      URL.revokeObjectURL(currentPreviewUrl)
      currentPreviewUrl = null
    }
    previewUrl.value = null
  }

  watch(
    source,
    (file) => {
      releasePreview()
      if (file) {
        currentPreviewUrl = URL.createObjectURL(file)
        previewUrl.value = currentPreviewUrl
      }
    },
    { immediate: true }
  )

  onBeforeUnmount(releasePreview)

  return { previewUrl }
}
