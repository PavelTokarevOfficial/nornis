<script setup lang="ts">
import { LoaderCircle } from '@lucide/vue'
import { Alert, AlertDescription, Button } from '~~/shared/ui'

defineProps<{
  loading: boolean
  notFound: boolean
  error: string | null
}>()

const emit = defineEmits<{
  retry: []
}>()

const { t } = useI18n()
const localePath = useLocalePath()
</script>

<template>
  <div class="flex min-h-dvh flex-col items-center justify-center gap-4 px-4 text-center">
    <div v-if="loading" class="flex items-center gap-2 text-sm text-muted-foreground">
      <LoaderCircle class="size-4 animate-spin" />
      {{ t('projects.loading') }}
    </div>
    <template v-else-if="notFound">
      <h1 class="text-2xl font-semibold tracking-tight">{{ t('projects.notFound.title') }}</h1>
      <p class="max-w-md text-muted-foreground">{{ t('projects.notFound.description') }}</p>
      <Button as-child>
        <NuxtLink :to="localePath('/app')">{{ t('projects.notFound.back') }}</NuxtLink>
      </Button>
    </template>
    <Alert v-else-if="error" variant="destructive" class="max-w-md text-left">
      <AlertDescription class="flex flex-col items-start gap-3">
        <span>{{ error }}</span>
        <Button type="button" variant="outline" size="sm" @click="emit('retry')">
          {{ t('projects.retry') }}
        </Button>
      </AlertDescription>
    </Alert>
  </div>
</template>
