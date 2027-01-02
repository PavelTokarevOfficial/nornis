<script setup lang="ts">
import { Languages, LogOut, Moon, Settings, Sparkles, Sun, SunMoon, Users } from '@lucide/vue'
import type { ProjectDetail } from '~~/entities/project'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  UserAvatar
} from '~~/shared/ui'
import { useProjectShell } from '../model/useProjectShell'
import DocumentTree from './DocumentTree.vue'

const props = defineProps<{
  project: ProjectDetail
}>()

const { t, locale, localePath, user, isDark, loggingOut, changeLocale, selectTheme, logout } =
  useProjectShell()
</script>

<template>
  <SidebarProvider :default-open="true">
    <Sidebar
      collapsible="icon"
      :mobile-title="t('app.sidebar.mobileTitle')"
      :mobile-description="t('app.sidebar.mobileDescription')"
    >
      <SidebarHeader class="p-2">
        <div
          class="flex items-center gap-1 group-data-[collapsible=icon]:flex-col group-data-[collapsible=icon]:items-center group-data-[collapsible=icon]:gap-2"
        >
          <SidebarMenu
            class="min-w-0 flex-1 group-data-[collapsible=icon]:flex-none group-data-[collapsible=icon]:items-center"
          >
            <SidebarMenuItem>
              <SidebarMenuButton as-child size="lg">
                <NuxtLink
                  :to="localePath('/app')"
                  :aria-label="t('brand')"
                  class="flex items-center gap-2"
                >
                  <span
                    class="grid size-8 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground"
                  >
                    <Sparkles class="size-4" />
                  </span>
                  <span class="font-semibold tracking-tight group-data-[collapsible=icon]:hidden">
                    {{ t('brand') }}
                  </span>
                </NuxtLink>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
          <SidebarTrigger class="shrink-0" :label="t('app.toggleSidebar')" />
        </div>
      </SidebarHeader>

      <SidebarContent>
        <DocumentTree :project="props.project" />
      </SidebarContent>

      <SidebarFooter class="group-data-[collapsible=icon]:p-1!">
        <SidebarMenu class="group-data-[collapsible=icon]:items-center">
          <SidebarMenuItem>
            <DropdownMenu v-if="user">
              <DropdownMenuTrigger as-child>
                <SidebarMenuButton
                  size="lg"
                  class="group-data-[collapsible=icon]:size-10!"
                  :aria-label="t('app.userMenu.open')"
                >
                  <UserAvatar :nickname="user.nickname" :avatar-url="user.avatarUrl" size="lg" />
                  <span class="truncate group-data-[collapsible=icon]:hidden">
                    {{ user.nickname }}
                  </span>
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="top" align="start" class="w-56">
                <DropdownMenuLabel class="flex flex-col gap-0.5">
                  <span class="font-medium">{{ user.nickname }}</span>
                  <span class="text-xs font-normal text-muted-foreground">{{ user.email }}</span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger>
                    <SunMoon />
                    {{ t('app.userMenu.theme') }}
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent>
                    <DropdownMenuRadioGroup
                      :model-value="isDark ? 'dark' : 'light'"
                      @update:model-value="selectTheme"
                    >
                      <DropdownMenuRadioItem value="light">
                        <Sun />
                        {{ t('app.userMenu.themeLight') }}
                      </DropdownMenuRadioItem>
                      <DropdownMenuRadioItem value="dark">
                        <Moon />
                        {{ t('app.userMenu.themeDark') }}
                      </DropdownMenuRadioItem>
                    </DropdownMenuRadioGroup>
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger>
                    <Languages />
                    {{ t('app.userMenu.language') }}
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent>
                    <DropdownMenuRadioGroup
                      :model-value="locale"
                      @update:model-value="changeLocale"
                    >
                      <DropdownMenuRadioItem value="ru">Русский</DropdownMenuRadioItem>
                      <DropdownMenuRadioItem value="en">English</DropdownMenuRadioItem>
                    </DropdownMenuRadioGroup>
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
                <template v-if="props.project.isOwner">
                  <DropdownMenuSeparator />
                  <DropdownMenuItem as-child>
                    <NuxtLink :to="localePath(`/app/project/${props.project.slug}/settings`)">
                      <Settings />
                      {{ t('projects.navigation.settings') }}
                    </NuxtLink>
                  </DropdownMenuItem>
                  <DropdownMenuItem as-child>
                    <NuxtLink :to="localePath(`/app/project/${props.project.slug}/members`)">
                      <Users />
                      {{ t('projects.navigation.members') }}
                    </NuxtLink>
                  </DropdownMenuItem>
                </template>
                <DropdownMenuSeparator />
                <DropdownMenuItem :disabled="loggingOut" @select="logout">
                  <LogOut />
                  {{ loggingOut ? t('auth.logout.submitting') : t('auth.logout.submit') }}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>

    <SidebarInset>
      <div class="flex min-h-svh w-full min-w-0 flex-1">
        <div class="relative flex min-h-svh min-w-0 flex-1 flex-col">
          <div class="absolute top-3 left-3 z-20 md:hidden">
            <SidebarTrigger :label="t('app.toggleSidebar')" />
          </div>
          <slot />
        </div>
        <slot name="side-panel" />
      </div>
    </SidebarInset>
  </SidebarProvider>
</template>
