<script setup lang="ts">
import { ProjectCard } from '~~/entities/project'
import { AppTopbar } from '~~/widgets/app-shell'
import CreateProjectDialog from './CreateProjectDialog.vue'
import { Alert, AlertDescription, Card, CardContent, Skeleton } from '~~/shared/ui'
import { useProjectsPage } from '../model/useProjectsPage'

const { t, user, projects, loading, error, onCreated } = useProjectsPage()
</script>

<template>
  <div v-if="user" class="flex min-h-dvh flex-col bg-muted/30">
    <AppTopbar />

    <main class="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
      <div class="flex flex-wrap items-start justify-between gap-4">
        <div class="max-w-2xl">
          <h1 class="text-3xl font-semibold tracking-tight">{{ t('projects.list.title') }}</h1>
          <p class="mt-2 text-muted-foreground">{{ t('projects.list.subtitle') }}</p>
        </div>
        <CreateProjectDialog @created="onCreated" />
      </div>

      <Alert v-if="error" variant="destructive" class="mt-6">
        <AlertDescription>{{ error }}</AlertDescription>
      </Alert>

      <div v-if="loading" class="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
        <Card v-for="index in 3" :key="index" class="overflow-hidden">
          <Skeleton class="aspect-video w-full rounded-none" />
          <CardContent class="flex flex-col gap-2 p-4">
            <Skeleton class="h-5 w-1/2" />
            <Skeleton class="h-4 w-full" />
            <Skeleton class="h-4 w-2/3" />
          </CardContent>
        </Card>
      </div>

      <div
        v-else-if="!error && projects.length === 0"
        class="mt-8 rounded-xl border border-dashed border-border bg-background px-5 py-12 text-center"
      >
        <p class="font-medium">{{ t('projects.list.empty') }}</p>
        <p class="mt-1 text-sm text-muted-foreground">{{ t('projects.list.emptyHint') }}</p>
      </div>

      <div v-else-if="!error" class="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        <ProjectCard v-for="project in projects" :key="project.id" :project="project" />
      </div>
    </main>
  </div>
</template>
