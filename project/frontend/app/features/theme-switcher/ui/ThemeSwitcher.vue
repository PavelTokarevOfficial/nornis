<script setup lang="ts">
import { useColorMode } from '@vueuse/core'
import { Moon, Sun } from '@lucide/vue'
import { Button } from '@/shared/ui'

const { t } = useI18n()

const colorMode = useColorMode({
  storageKey: 'nornis-theme',
  initialValue: 'auto',
  modes: { auto: '', light: 'light', dark: 'dark' }
})

function toggleTheme() {
  colorMode.value = colorMode.value === 'dark' ? 'light' : 'dark'
}
</script>

<template>
  <Button
    type="button"
    variant="ghost"
    size="icon-sm"
    :aria-label="t('theme.toggle')"
    :title="t('theme.toggle')"
    @click="toggleTheme"
  >
    <Sun aria-hidden="true" class="hidden dark:block" />
    <Moon aria-hidden="true" class="block dark:hidden" />
  </Button>
</template>
