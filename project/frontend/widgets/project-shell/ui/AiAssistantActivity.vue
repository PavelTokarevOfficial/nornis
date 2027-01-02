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
import AiToolStepItem from './AiToolStepItem.vue'

const props = withDefaults(
  defineProps<{
    reasoning?: string
    steps?: AiToolStep[]
    streaming?: boolean
    stepLabel: (step: AiToolStep) => string
    stepError: (step: AiToolStep) => string | null
    stepPath: (step: AiToolStep) => string | null
  }>(),
  {
    reasoning: '',
    steps: () => [],
    streaming: false
  }
)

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

    <AiToolStepItem
      v-for="step in steps"
      :key="step.id"
      :label="stepLabel(step)"
      :status="step.status"
      :error="stepError(step)"
      :to="stepPath(step)"
    />
  </Trace>
</template>
