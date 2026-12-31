<script setup lang="ts">
import { Lock } from '@lucide/vue'
import { useLocalePath } from '#imports'
import { Badge } from '~~/shared/ui'
import type { ProjectSummary } from '../model/types'
import MemberAvatars from './MemberAvatars.vue'
import ProjectCover from './ProjectCover.vue'

defineProps<{
  project: ProjectSummary
}>()

const { t } = useI18n()
const localePath = useLocalePath()
</script>

<template>
  <NuxtLink
    :to="localePath(`/app/project/${project.slug}`)"
    class="group flex flex-col overflow-hidden rounded-xl border border-border bg-card transition-colors hover:border-primary/60 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
  >
    <ProjectCover :cover-url="project.coverUrl" :alt="project.title" />
    <div class="flex flex-1 flex-col gap-3 p-4">
      <div class="flex items-start justify-between gap-3">
        <h3 class="line-clamp-1 font-medium">{{ project.title }}</h3>
        <Badge variant="outline" class="shrink-0 gap-1">
          <Lock v-if="project.visibility === 'PRIVATE'" class="size-3" />
          {{ t(`projects.visibility.${project.visibility}`) }}
        </Badge>
      </div>
      <p
        v-if="project.description"
        class="line-clamp-2 min-h-10 text-sm leading-5 text-muted-foreground"
      >
        {{ project.description }}
      </p>
      <div v-else class="min-h-10" />
      <div class="mt-auto flex items-center justify-between gap-3 pt-1">
        <MemberAvatars :owner="project.owner" :members="project.members" />
        <span class="truncate text-xs text-muted-foreground">
          {{ project.owner.nickname }}
        </span>
      </div>
    </div>
  </NuxtLink>
</template>
