<script setup lang="ts">
import { LogOut, Sparkles, UserRound } from '@lucide/vue'
import { LocaleSwitcher } from '~~/features/locale-switcher'
import { ThemeSwitcher } from '~~/features/theme-switcher'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  UserAvatar
} from '~~/shared/ui'
import { useAppTopbar } from '../model/useAppTopbar'

const { t, localePath, user, loggingOut, logout } = useAppTopbar()
</script>

<template>
  <div class="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 pt-4 sm:px-6">
    <NuxtLink :to="localePath('/app')" class="flex items-center gap-2 font-semibold tracking-tight">
      <span class="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground">
        <Sparkles class="size-4" />
      </span>
      <span>{{ t('brand') }}</span>
    </NuxtLink>

    <div class="flex items-center gap-1">
      <ThemeSwitcher />
      <LocaleSwitcher />
      <DropdownMenu v-if="user">
        <DropdownMenuTrigger as-child>
          <button
            type="button"
            class="cursor-pointer rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            :aria-label="t('app.userMenu.open')"
          >
            <UserAvatar
              :nickname="user.nickname"
              :avatar-url="user.avatarUrl"
              size="lg"
            />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" class="w-56">
          <DropdownMenuLabel class="flex flex-col gap-0.5">
            <span class="font-medium">{{ user.nickname }}</span>
            <span class="text-xs font-normal text-muted-foreground">{{ user.email }}</span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem as-child>
            <NuxtLink :to="localePath('/app/profile/info')">
              <UserRound />
              {{ t('app.userMenu.profile') }}
            </NuxtLink>
          </DropdownMenuItem>
          <DropdownMenuItem :disabled="loggingOut" @select="logout">
            <LogOut />
            {{ loggingOut ? t('auth.logout.submitting') : t('auth.logout.submit') }}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  </div>
</template>
