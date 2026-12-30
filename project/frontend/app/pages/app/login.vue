<script setup lang="ts">
import { Sparkles } from '@lucide/vue'
import { computed, onMounted } from 'vue'
import { LoginForm } from '@/features/auth'
import { LocaleSwitcher } from '@/features/locale-switcher'
import { ThemeSwitcher } from '@/features/theme-switcher'
import { useAuthSession } from '@/shared/auth'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui'

const { t } = useI18n()
const localePath = useLocalePath()
const session = useAuthSession()

const appPath = computed(() => localePath('/app'))

useSeoMeta({
  title: () => t('meta.loginTitle')
})

function onSuccess(): void {
  void navigateTo(appPath.value, { replace: true })
}

onMounted(() => {
  if (session.value) {
    void navigateTo(appPath.value, { replace: true })
  }
})
</script>

<template>
  <div class="flex min-h-dvh flex-col bg-muted/30">
    <header class="border-b border-border bg-background">
      <div
        class="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6"
      >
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

        <div class="flex items-center gap-2">
          <ThemeSwitcher />
          <LocaleSwitcher />
        </div>
      </div>
    </header>

    <main class="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-12 sm:px-6">
      <Card>
        <CardHeader>
          <CardTitle>{{ t('auth.login.title') }}</CardTitle>
          <CardDescription>{{ t('auth.login.description') }}</CardDescription>
        </CardHeader>
        <CardContent>
          <LoginForm @success="onSuccess" />
        </CardContent>
      </Card>
    </main>
  </div>
</template>
