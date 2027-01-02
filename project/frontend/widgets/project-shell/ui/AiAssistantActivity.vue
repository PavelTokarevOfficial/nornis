<script setup lang="ts">
import { ref, watch } from 'vue'
import { Brain } from '@lucide/vue'
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceIcon,
  TraceLine,
  TraceTitle
} from '~~/shared/ui'
import type { AiToolStep } from '../model/aiChat.types'
import AiImageConfirmation from './AiImageConfirmation.vue'
import AiToolStepItem from './AiToolStepItem.vue'

const props = withDefaults(
  defineProps<{
    reasoning?: string
    steps?: AiToolStep[]
    streaming?: boolean
    stepLabel: (step: AiToolStep) => string
    stepError: (step: AiToolStep) => string | null
    stepPath: (step: AiToolStep) => string | null
    imageAction?: { generationId: number; action: 'approve' | 'reject' } | null
    imageDisabled?: boolean
  }>(),
  {
    reasoning: '',
    steps: () => [],
    streaming: false,
    imageAction: null,
    imageDisabled: false
  }
)

const emit = defineEmits<{
  approveImage: [step: AiToolStep]
  rejectImage: [step: AiToolStep]
}>()

const { t } = useI18n()
const reasoningOpen = ref(false)

watch(
  () => [props.streaming, props.reasoning.length > 0] as const,
  ([streaming, hasReasoning]) => {
    if (streaming && hasReasoning) {
      reasoningOpen.value = true
    }
  },
  { immediate: true }
)

function imageBusyAction(step: AiToolStep): 'approve' | 'reject' | null {
  const generationId = step.result?.generationId
  if (
    generationId === undefined ||
    !props.imageAction ||
    props.imageAction.generationId !== generationId
  ) {
    return null
  }
  return props.imageAction.action
}
</script>

<template>
  <Trace v-if="reasoning || steps.length > 0" class="gap-1.5">
    <TraceCollapsible v-if="reasoning" v-model:open="reasoningOpen" :unmount-on-hide="false">
      <TraceCollapsibleTrigger class="text-xs">
        <TraceLine :status="streaming ? 'running' : undefined" class="text-xs">
          <TraceIcon>
            <Brain />
          </TraceIcon>
          <TraceTitle>
            {{ streaming ? t('ai.reasoning.active') : t('ai.reasoning.title') }}
          </TraceTitle>
        </TraceLine>
      </TraceCollapsibleTrigger>
      <TraceCollapsibleContent class="text-xs whitespace-pre-wrap">
        {{ reasoning }}
      </TraceCollapsibleContent>
    </TraceCollapsible>

    <template v-for="step in steps" :key="step.id">
      <AiToolStepItem
        :label="stepLabel(step)"
        :status="step.status"
        :error="stepError(step)"
        :to="stepPath(step)"
      />
      <AiImageConfirmation
        v-if="
          step.name === 'generate_image' &&
          step.status === 'pending' &&
          step.result?.generationId !== undefined
        "
        :step="step"
        :busy-action="imageBusyAction(step)"
        :disabled="imageDisabled"
        @approve="emit('approveImage', step)"
        @reject="emit('rejectImage', step)"
      />
    </template>
  </Trace>
</template>
