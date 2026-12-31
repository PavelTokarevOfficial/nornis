<script setup lang="ts">
import { Moon, Sun } from '@lucide/vue'
import { Button } from '~~/shared/ui'
import { useAppTheme } from '../model/theme'

const { t } = useI18n()
const { toggleTheme } = useAppTheme()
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
