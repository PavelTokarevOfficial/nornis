<script setup lang="ts">
import { ProjectPageLayout } from '~~/widgets/project-shell'
import { useProjectDetailPage } from '../model/useProjectDetailPage'

const { session, project, loading, notFound, error, loadProject } = useProjectDetailPage()
</script>

<template>
  <div v-if="session" class="min-h-dvh bg-background">
    <ProjectPageLayout
      :project="project"
      :loading="loading"
      :not-found="notFound"
      :error="error"
      @retry="loadProject"
    >
      <div class="flex-1" />
    </ProjectPageLayout>
  </div>
</template>
