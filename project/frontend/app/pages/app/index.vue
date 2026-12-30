<script setup lang="ts">
import { ArrowLeft, BookOpen, Globe2, Sparkles, Users } from '@lucide/vue'
import { computed, watch } from 'vue'
import { LogoutButton } from '@/features/auth'
import { LocaleSwitcher } from '@/features/locale-switcher'
import { ThemeSwitcher } from '@/features/theme-switcher'
import { useAuthSession } from '@/shared/auth'
import { Badge, Button, Card, CardDescription, CardHeader, CardTitle } from '@/shared/ui'

const { t } = useI18n()
const localePath = useLocalePath()
const session = useAuthSession()
const user = computed(() => session.value?.user ?? null)

useSeoMeta({
  title: () => t('meta.appTitle')
})

const sections = [
  { key: 'worlds', icon: Globe2 },
  { key: 'characters', icon: Users },
  { key: 'stories', icon: BookOpen }
] as const

watch(
  session,
  (value) => {
    if (!value) {
      void navigateTo(localePath('/app/login'), { replace: true })
    }
  },
  { immediate: true }
)
</script>

<template>
  <div v-if="user" class="flex min-h-dvh flex-col bg-muted/30">
    <header class="border-b border-border bg-background">
      <div
        class="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6"
      >
        <div class="flex items-center gap-3">
          <NuxtLink
            :to="localePath('/')"
            class="flex items-center gap-2 font-semibold tracking-tight"
          >
            <span
              class="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground"
            >
              <Sparkles class="size-4" />
            </span>
            <span>{{ t('brand') }}</span>
          </NuxtLink>
          <Badge variant="secondary" class="hidden sm:inline-flex">{{ t('app.title') }}</Badge>
        </div>

        <div class="flex items-center gap-2">
          <ThemeSwitcher />
          <LocaleSwitcher />
          <Button as-child variant="outline" size="sm">
            <NuxtLink :to="localePath('/')">
              <ArrowLeft class="size-4" />
              <span class="hidden sm:inline">{{ t('app.backToLanding') }}</span>
            </NuxtLink>
          </Button>
        </div>
      </div>
    </header>

    <main class="mx-auto w-full max-w-6xl flex-1 px-4 py-12 sm:px-6">
      <div class="max-w-2xl">
        <h1 class="text-3xl font-semibold tracking-tight">{{ t('app.title') }}</h1>
        <p class="mt-3 leading-7 text-muted-foreground">{{ t('app.subtitle') }}</p>
      </div>

      <div
        class="mt-8 flex flex-col gap-4 rounded-xl border border-border bg-background p-5 sm:flex-row sm:items-center sm:justify-between"
      >
        <div class="flex flex-col gap-1">
          <span class="text-sm text-muted-foreground">{{ t('auth.session.signedInAs') }}</span>
          <div class="flex flex-wrap items-center gap-2">
            <span class="font-medium">{{ user.email }}</span>
            <Badge variant="secondary">{{ t(`auth.roles.${user.role}`) }}</Badge>
          </div>
        </div>
        <LogoutButton />
      </div>

      <div class="mt-10 grid gap-5 md:grid-cols-3">
        <Card v-for="section in sections" :key="section.key">
          <CardHeader>
            <div class="mb-2 grid size-10 place-items-center rounded-lg bg-primary/10 text-primary">
              <component :is="section.icon" class="size-5" />
            </div>
            <CardTitle>{{ t(`app.sections.${section.key}.title`) }}</CardTitle>
            <CardDescription class="leading-6">
              {{ t(`app.sections.${section.key}.description`) }}
            </CardDescription>
          </CardHeader>
        </Card>
      </div>

      <div
        class="mt-8 rounded-xl border border-dashed border-border bg-background px-5 py-4 text-sm text-muted-foreground"
      >
        {{ t('app.notice') }}
      </div>
    </main>
  </div>
</template>
