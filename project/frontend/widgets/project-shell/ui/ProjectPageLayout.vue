<script setup lang="ts">
import type { ProjectDetail } from '~~/entities/project'
import AiChatPanel from './AiChatPanel.vue'
import ProjectPageState from './ProjectPageState.vue'
import ProjectShell from './ProjectShell.vue'

defineProps<{
  project: ProjectDetail | null
  loading: boolean
  notFound: boolean
  error: string | null
}>()

const emit = defineEmits<{
  retry: []
}>()
</script>

<template>
  <ProjectShell v-if="project" :project="project">
    <slot />
    <template #side-panel>
      <AiChatPanel :project="project" />
    </template>
  </ProjectShell>
  <ProjectPageState
    v-else
    :loading="loading"
    :not-found="notFound"
    :error="error"
    @retry="emit('retry')"
  />
</template>
