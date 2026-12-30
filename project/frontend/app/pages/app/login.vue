<script setup lang="ts">
import { ArrowLeft } from '@lucide/vue'
import { computed, onMounted } from 'vue'
import { LoginForm } from '@/features/auth'
import { LocaleSwitcher } from '@/features/locale-switcher'
import { ThemeSwitcher } from '@/features/theme-switcher'
import { useAuthSession } from '@/shared/auth'
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui'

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
    <div class="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 pt-4 sm:px-6">
      <Button as-child variant="ghost" size="sm">
        <NuxtLink :to="localePath('/')">
          <ArrowLeft class="size-4" />
          {{ t('app.backToLanding') }}
        </NuxtLink>
      </Button>
      <div class="flex items-center gap-1">
        <ThemeSwitcher />
        <LocaleSwitcher />
      </div>
    </div>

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
