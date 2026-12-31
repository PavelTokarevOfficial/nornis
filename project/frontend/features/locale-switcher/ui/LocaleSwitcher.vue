<script setup lang="ts">
import { Button } from '~~/shared/ui'
import { useLocaleSwitcher } from '../model/useLocaleSwitcher'

const { locale, localeItems, switchLocalePath } = useLocaleSwitcher()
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
