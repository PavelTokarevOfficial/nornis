<script setup lang="ts">
import { ImageIcon } from '@lucide/vue'
import { cn } from '~~/shared/lib'
import { useProjectCover } from '../model/useProjectCover'

const props = defineProps<{
  coverUrl: string | null
  alt: string
  class?: string
}>()

const { objectUrl } = useProjectCover(() => props.coverUrl)
</script>

<template>
  <div :class="cn('aspect-video w-full overflow-hidden bg-muted', props.class)">
    <img v-if="objectUrl" :src="objectUrl" :alt="alt" class="h-full w-full object-cover" />
    <div
      v-else
      class="flex h-full w-full items-center justify-center text-muted-foreground"
      aria-hidden="true"
    >
      <ImageIcon class="size-8" />
    </div>
  </div>
</template>
