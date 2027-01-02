<script setup lang="ts">
import { computed } from 'vue'
import { Image as ImageIcon } from '@lucide/vue'
import {
  Button,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
  Spinner
} from '~~/shared/ui'
import type { AiToolStep } from '../model/aiChat.types'

const props = defineProps<{
  step: AiToolStep
  busyAction?: 'approve' | 'reject' | null
  disabled?: boolean
}>()

const emit = defineEmits<{
  approve: []
  reject: []
}>()

const { t } = useI18n()

const documentTitle = computed(
  () =>
    props.step.result?.title ?? `#${props.step.result?.documentId ?? props.step.input.documentId}`
)
const modelName = computed(() => props.step.result?.modelName ?? '')
const isBusy = computed(() => props.busyAction !== null && props.busyAction !== undefined)
</script>

<template>
  <Item
    variant="outline"
    size="sm"
    class="my-1 items-start"
    data-slot="image-confirmation"
    :data-generation-id="step.result?.generationId"
  >
    <ItemMedia variant="icon" class="text-muted-foreground">
      <ImageIcon />
    </ItemMedia>
    <ItemContent class="min-w-0">
      <ItemTitle>
        {{ t('ai.image.confirmation.title', { title: documentTitle }) }}
      </ItemTitle>
      <ItemDescription>
        {{ t('ai.image.confirmation.description', { model: modelName }) }}
      </ItemDescription>
      <p
        v-if="step.input.prompt"
        class="max-h-32 min-w-0 overflow-y-auto text-xs leading-relaxed break-words whitespace-pre-wrap text-foreground/80"
      >
        {{ step.input.prompt }}
      </p>
    </ItemContent>
    <ItemActions class="w-full basis-full flex-wrap justify-end">
      <Button
        type="button"
        variant="outline"
        size="sm"
        data-image-reject
        :disabled="disabled || isBusy"
        @click="emit('reject')"
      >
        <Spinner v-if="busyAction === 'reject'" class="size-3.5" />
        {{ t('ai.image.confirmation.deny') }}
      </Button>
      <Button
        type="button"
        size="sm"
        data-image-approve
        :disabled="disabled || isBusy"
        @click="emit('approve')"
      >
        <Spinner v-if="busyAction === 'approve'" class="size-3.5" />
        {{
          busyAction === 'approve'
            ? t('ai.image.confirmation.approving')
            : t('ai.image.confirmation.approve')
        }}
      </Button>
    </ItemActions>
  </Item>
</template>
