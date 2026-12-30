<script setup lang="ts">
import { computed } from 'vue'
import { Button } from '@/shared/ui'

const { locale, locales } = useI18n()
const switchLocalePath = useSwitchLocalePath()

const localeItems = computed(() =>
  locales.value.map((item) => {
    const code = typeof item === 'string' ? item : item.code
    return { code, label: code.toUpperCase() }
  })
)
</script>

<template>
  <div class="flex items-center gap-1" aria-label="Language">
    <Button
      v-for="item in localeItems"
      :key="item.code"
      as-child
      size="sm"
      :variant="locale === item.code ? 'secondary' : 'ghost'"
    >
      <NuxtLink
        :to="switchLocalePath(item.code)"
        :aria-current="locale === item.code ? 'true' : undefined"
      >
        {{ item.label }}
      </NuxtLink>
    </Button>
  </div>
</template>
