import { useColorMode } from '@vueuse/core'
import { computed } from 'vue'

export function useAppTheme() {
  const colorMode = useColorMode({
    storageKey: 'nornis-theme',
    initialValue: 'auto',
    modes: { auto: '', light: 'light', dark: 'dark' }
  })

  const isDark = computed(() => colorMode.value === 'dark')

  function setTheme(theme: 'light' | 'dark'): void {
    colorMode.value = theme
  }

  function toggleTheme(): void {
    colorMode.value = colorMode.value === 'dark' ? 'light' : 'dark'
  }

  return { colorMode, isDark, setTheme, toggleTheme }
}
