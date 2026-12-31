<script setup lang="ts">
import ProjectMembersPanel from './ProjectMembersPanel.vue'
import { ProjectPageLayout } from '~~/widgets/project-shell'
import { useProjectMembersPage } from '../model/useProjectMembersPage'

const { t, session, project, loading, notFound, error, loadProject } = useProjectMembersPage()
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
      <div class="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6">
        <h1 class="text-2xl font-semibold tracking-tight">{{ t('projects.members.title') }}</h1>
        <p class="mt-1 text-sm text-muted-foreground">
          {{ t('projects.members.description') }}
        </p>
        <div class="mt-6">
          <ProjectMembersPanel v-if="project" :slug="project.slug" />
        </div>
      </div>
    </ProjectPageLayout>
  </div>
</template>
