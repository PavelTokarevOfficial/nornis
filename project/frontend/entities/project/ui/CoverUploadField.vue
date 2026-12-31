<script setup lang="ts">
import { ImageIcon } from '@lucide/vue'
import ProjectCover from './ProjectCover.vue'
import { Input, Label } from '~~/shared/ui'
import { COVER_ACCEPT } from '../model/cover'
import { useCoverPreview } from '../model/useCoverPreview'

const props = defineProps<{
  modelValue: File | null
  existingCoverUrl?: string | null
  error?: string | null
}>()

const emit = defineEmits<{
  'update:modelValue': [file: File | null]
}>()

const { t } = useI18n()
const { previewUrl } = useCoverPreview(() => props.modelValue)

function onChange(event: Event): void {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0] ?? null
  emit('update:modelValue', file)
}
</script>

<template>
  <div class="flex flex-col gap-2">
    <Label for="project-cover">{{ t('projects.cover.label') }}</Label>
    <div class="aspect-video w-full overflow-hidden rounded-lg border border-border bg-muted">
      <img v-if="previewUrl" :src="previewUrl" alt="" class="h-full w-full object-cover" />
      <ProjectCover
        v-else-if="existingCoverUrl"
        :cover-url="existingCoverUrl"
        :alt="t('projects.cover.label')"
      />
      <div
        v-else
        class="flex h-full w-full items-center justify-center text-muted-foreground"
        aria-hidden="true"
      >
        <ImageIcon class="size-8" />
      </div>
    </div>
    <Input
      id="project-cover"
      type="file"
      :accept="COVER_ACCEPT"
      :aria-invalid="Boolean(error)"
      @change="onChange"
    />
    <p v-if="error" class="text-sm text-destructive">{{ error }}</p>
    <p v-else class="text-sm text-muted-foreground">{{ t('projects.cover.help') }}</p>
  </div>
</template>
