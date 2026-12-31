<script setup lang="ts">
import ProjectSettingsForm from './ProjectSettingsForm.vue'
import { ProjectPageLayout } from '~~/widgets/project-shell'
import { useProjectSettingsPage } from '../model/useProjectSettingsPage'

const { t, session, project, loading, notFound, error, loadProject, onUpdated } =
  useProjectSettingsPage()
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
        <h1 class="text-2xl font-semibold tracking-tight">{{ t('projects.settings.title') }}</h1>
        <p class="mt-1 text-sm text-muted-foreground">
          {{ t('projects.settings.description') }}
        </p>
        <div class="mt-6">
          <ProjectSettingsForm
            v-if="project"
            :key="project.id"
            :project="project"
            @updated="onUpdated"
          />
        </div>
      </div>
    </ProjectPageLayout>
  </div>
</template>
