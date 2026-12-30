<script setup lang="ts">
import { ref } from 'vue'
import { useApi } from '@/shared/api'
import { Button } from '@/shared/ui'
import { logout } from '../model/auth'

const { t } = useI18n()
const api = useApi()
const submitting = ref(false)

async function onClick(): Promise<void> {
  if (submitting.value) {
    return
  }
  submitting.value = true
  try {
    await logout(api)
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <Button
    type="button"
    variant="outline"
    size="sm"
    :disabled="submitting"
    :aria-busy="submitting"
    @click="onClick"
  >
    {{ submitting ? t('auth.logout.submitting') : t('auth.logout.submit') }}
  </Button>
</template>
