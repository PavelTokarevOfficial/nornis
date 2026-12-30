<script setup lang="ts">
import {
  ArrowRight,
  BookOpen,
  Bug,
  Compass,
  HeartHandshake,
  Lightbulb,
  PenLine,
  ShieldCheck,
  Sparkles,
  Users
} from '@lucide/vue'
import { LocaleSwitcher } from '@/features/locale-switcher'
import { ThemeSwitcher } from '@/features/theme-switcher'
import { Badge, Button, Card, CardDescription, CardHeader, CardTitle, Separator } from '@/shared/ui'

const { t, tm, rt } = useI18n()
const localePath = useLocalePath()

useSeoMeta({
  title: () => t('meta.landingTitle'),
  description: () => t('landing.subtitle')
})

const stepIcons = [Compass, Users, Sparkles]
const competencyIcons = [BookOpen, Users, Compass, PenLine, ShieldCheck, Lightbulb, Bug]
</script>

<template>
  <div class="flex min-h-dvh flex-col">
    <header class="sticky top-0 z-30 border-b border-border/60 bg-background/80 backdrop-blur">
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

        <nav class="flex items-center gap-1 sm:gap-2">
          <Button as-child variant="ghost" size="sm" class="hidden sm:inline-flex">
            <a href="#how-it-works">{{ t('nav.howItWorks') }}</a>
          </Button>
          <ThemeSwitcher />
          <LocaleSwitcher />
          <Button as-child size="sm">
            <NuxtLink :to="localePath('/app')">{{ t('nav.app') }}</NuxtLink>
          </Button>
        </nav>
      </div>
    </header>

    <main class="flex-1">
      <section class="relative overflow-hidden border-b border-border/60">
        <div
          class="pointer-events-none absolute inset-0 bg-linear-to-b from-primary/10 via-background to-background"
        />
        <div
          class="relative mx-auto flex max-w-6xl flex-col items-center px-4 py-24 text-center sm:px-6 sm:py-32"
        >
          <Badge variant="outline" class="mb-6 gap-1.5 bg-background/80 px-3 py-1 text-xs">
            <Sparkles class="size-3.5" />
            {{ t('landing.badge') }}
          </Badge>
          <h1 class="max-w-3xl text-balance text-4xl font-semibold tracking-tight sm:text-6xl">
            {{ t('landing.title') }}
          </h1>
          <p
            class="mt-6 max-w-2xl text-balance text-base leading-7 text-muted-foreground sm:text-lg"
          >
            {{ t('landing.subtitle') }}
          </p>
          <div class="mt-10 flex flex-col gap-3 sm:flex-row">
            <Button as-child size="lg">
              <NuxtLink :to="localePath('/app')">
                {{ t('landing.primaryCta') }}
                <ArrowRight class="size-4" />
              </NuxtLink>
            </Button>
            <Button as-child size="lg" variant="outline">
              <a href="#how-it-works">{{ t('landing.secondaryCta') }}</a>
            </Button>
          </div>
        </div>
      </section>

      <section id="how-it-works" class="mx-auto w-full max-w-6xl scroll-mt-20 px-4 py-20 sm:px-6">
        <div class="max-w-2xl">
          <h2 class="text-3xl font-semibold tracking-tight sm:text-4xl">
            {{ t('landing.stepsTitle') }}
          </h2>
          <p class="mt-3 text-muted-foreground">{{ t('landing.stepsSubtitle') }}</p>
        </div>

        <div class="mt-10 grid gap-5 md:grid-cols-3">
          <Card v-for="(step, index) in tm('landing.steps')" :key="index" class="bg-card/60">
            <CardHeader>
              <div
                class="mb-2 grid size-10 place-items-center rounded-lg bg-primary/10 text-primary"
              >
                <component :is="stepIcons[index]" class="size-5" />
              </div>
              <CardTitle class="text-xl">{{ rt(step.title) }}</CardTitle>
              <CardDescription class="leading-6">{{ rt(step.description) }}</CardDescription>
            </CardHeader>
          </Card>
        </div>
      </section>

      <section class="bg-zinc-950 text-zinc-50">
        <div class="mx-auto w-full max-w-6xl px-4 py-20 sm:px-6">
          <div class="max-w-2xl">
            <Badge variant="secondary" class="mb-5 bg-white/10 text-zinc-100">
              {{ t('landing.badge') }}
            </Badge>
            <h2 class="text-3xl font-semibold tracking-tight sm:text-4xl">
              {{ t('landing.screenwriterTitle') }}
            </h2>
            <p class="mt-4 leading-7 text-zinc-400">{{ t('landing.screenwriterSubtitle') }}</p>
          </div>

          <div class="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div
              v-for="(item, index) in tm('landing.competencies')"
              :key="index"
              class="rounded-xl border border-white/10 bg-white/[0.03] p-5"
            >
              <div class="flex items-center gap-3">
                <component :is="competencyIcons[index]" class="size-5 text-primary" />
                <h3 class="font-medium">{{ rt(item.title) }}</h3>
              </div>
              <p class="mt-3 text-sm leading-6 text-zinc-400">{{ rt(item.description) }}</p>
            </div>
          </div>
        </div>
      </section>

      <section class="mx-auto w-full max-w-6xl px-4 py-20 sm:px-6">
        <div
          class="flex flex-col items-start justify-between gap-8 rounded-2xl border border-border bg-muted/40 p-8 sm:p-12 lg:flex-row lg:items-center"
        >
          <div class="max-w-xl">
            <h2 class="text-3xl font-semibold tracking-tight">{{ t('landing.ctaTitle') }}</h2>
            <p class="mt-3 text-muted-foreground">{{ t('landing.ctaSubtitle') }}</p>
          </div>
          <Button as-child size="lg">
            <NuxtLink :to="localePath('/app')">
              {{ t('landing.ctaButton') }}
              <ArrowRight class="size-4" />
            </NuxtLink>
          </Button>
        </div>
      </section>
    </main>

    <footer class="border-t border-border/60">
      <div
        class="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6"
      >
        <div class="flex items-center gap-2 font-medium text-foreground">
          <HeartHandshake class="size-4" />
          {{ t('brand') }}
        </div>
        <Separator class="sm:hidden" />
        <p>{{ t('landing.footer') }}</p>
      </div>
    </footer>
  </div>
</template>
