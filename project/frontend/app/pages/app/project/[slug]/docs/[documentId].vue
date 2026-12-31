<script setup lang="ts">
import { DocumentPage } from '~~/pages/document'

definePageMeta({
  key: (route) => `${String(route.name)}:${String(route.params.slug)}`
})
</script>

<template>
  <DocumentPage />
</template>
