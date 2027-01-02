<script setup lang="ts">
import { CircleCheck, CircleX, Clock, LoaderCircle } from '@lucide/vue'
import { TraceIcon, TraceLine, TraceTitle } from '~~/shared/ui'
import type { AiToolStep } from '../model/aiChat.types'

defineProps<{
  label: string
  status: AiToolStep['status']
  error: string | null
  to: string | null
}>()
</script>

<template>
  <div class="flex flex-col gap-0.5">
    <TraceLine :status="status === 'done' ? undefined : status" class="text-xs">
      <TraceIcon>
        <LoaderCircle v-if="status === 'running'" class="animate-spin" />
        <CircleCheck v-else-if="status === 'done'" />
        <Clock v-else-if="status === 'pending'" />
        <CircleX v-else />
      </TraceIcon>
      <TraceTitle>
        <NuxtLink v-if="to" :to="to" class="no-underline transition-colors hover:text-foreground">
          {{ label }}
        </NuxtLink>
        <template v-else>{{ label }}</template>
      </TraceTitle>
    </TraceLine>
    <span v-if="error" class="pl-6 text-xs text-destructive">{{ error }}</span>
  </div>
</template>
