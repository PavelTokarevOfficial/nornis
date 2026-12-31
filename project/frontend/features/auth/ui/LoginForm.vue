<script setup lang="ts">
import { Alert, AlertDescription, Button, Input, Label } from '~~/shared/ui'
import { useLoginForm } from '../model/useLoginForm'

const emit = defineEmits<{
  success: []
}>()

const { t, email, password, error, submitting, submit } = useLoginForm(() => {
  emit('success')
})
</script>

<template>
  <form class="flex flex-col gap-5" novalidate @submit.prevent="submit">
    <Alert v-if="error" variant="destructive">
      <AlertDescription>{{ error }}</AlertDescription>
    </Alert>

    <div class="flex flex-col gap-2">
      <Label for="login-email">{{ t('auth.login.email') }}</Label>
      <Input
        id="login-email"
        v-model="email"
        type="email"
        name="email"
        autocomplete="email"
        :placeholder="t('auth.login.emailPlaceholder')"
        :aria-invalid="Boolean(error)"
        :disabled="submitting"
      />
    </div>

    <div class="flex flex-col gap-2">
      <Label for="login-password">{{ t('auth.login.password') }}</Label>
      <Input
        id="login-password"
        v-model="password"
        type="password"
        name="password"
        autocomplete="current-password"
        :placeholder="t('auth.login.passwordPlaceholder')"
        :aria-invalid="Boolean(error)"
        :disabled="submitting"
      />
    </div>

    <Button type="submit" class="w-full" :disabled="submitting" :aria-busy="submitting">
      {{ submitting ? t('auth.login.submitting') : t('auth.login.submit') }}
    </Button>
  </form>
</template>
