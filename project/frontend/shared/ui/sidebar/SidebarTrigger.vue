<script setup lang="ts">
import type { HTMLAttributes } from 'vue'

import { PanelLeftIcon } from '@lucide/vue'
import { cn } from 'cn'
import { Button } from '~~/shared/ui/button'
import { useSidebar } from './utils'

const props = withDefaults(
  defineProps<{
    class?: HTMLAttributes['class']
    label?: string
  }>(),
  {
    label: 'Toggle Sidebar'
  }
)

const { toggleSidebar } = useSidebar()
</script>

<template>
  <Button
    data-sidebar="trigger"
    data-slot="sidebar-trigger"
    variant="ghost"
    size="icon-sm"
    :class="cn('', props.class)"
    @click="toggleSidebar"
  >
    <PanelLeftIcon class="cn-rtl-flip" />
    <span class="sr-only">{{ props.label }}</span>
  </Button>
</template>
