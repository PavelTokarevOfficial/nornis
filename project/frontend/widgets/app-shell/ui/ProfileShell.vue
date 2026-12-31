<script setup lang="ts">
import { UserRound } from '@lucide/vue'
import { cn } from '~~/shared/lib'
import { useProfileShell } from '../model/useProfileShell'
import AppTopbar from './AppTopbar.vue'

const { t, infoPath, isInfoActive } = useProfileShell()
</script>

<template>
  <div class="flex min-h-dvh flex-col bg-muted/30">
    <AppTopbar />

    <div
      class="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6 md:flex-row md:gap-8"
    >
      <aside class="w-full shrink-0 md:w-56">
        <nav :aria-label="t('profile.navigation.label')" class="flex flex-col gap-1">
          <p
            class="px-2.5 pb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase"
          >
            {{ t('profile.navigation.label') }}
          </p>
          <NuxtLink
            :to="infoPath"
            :class="
              cn(
                'flex items-center gap-2 rounded-md px-2.5 py-2 text-sm font-medium transition-colors',
                isInfoActive
                  ? 'bg-background text-foreground shadow-xs'
                  : 'text-muted-foreground hover:bg-background/60 hover:text-foreground'
              )
            "
            :aria-current="isInfoActive ? 'page' : undefined"
          >
            <UserRound class="size-4" />
            {{ t('profile.navigation.info') }}
          </NuxtLink>
        </nav>
      </aside>

      <main class="min-w-0 flex-1">
        <slot />
      </main>
    </div>
  </div>
</template>
