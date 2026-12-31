<script setup lang="ts">
import { Button } from '~~/shared/ui'
import { useLogout } from '../model/useLogout'

const { t } = useI18n()
const { submitting, logout } = useLogout()
</script>

<template>
  <Button
    type="button"
    variant="outline"
    size="sm"
    :disabled="submitting"
    :aria-busy="submitting"
    @click="logout"
  >
    {{ submitting ? t('auth.logout.submitting') : t('auth.logout.submit') }}
  </Button>
</template>
