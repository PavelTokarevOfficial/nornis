<script setup lang="ts">
import { ref } from 'vue'
import { ApiError, useApi } from '@/shared/api'
import { Alert, AlertDescription, Button, Input, Label } from '@/shared/ui'
import { login } from '../model/auth'

const emit = defineEmits<{
  success: []
}>()

const { t } = useI18n()
const api = useApi()

// Temporary development convenience: prefill the seeded admin account.
const email = ref('admin@gmail.com')
const password = ref('admin')
const error = ref<string | null>(null)
const submitting = ref(false)

function validate(): string | null {
  if (!email.value.trim() || !password.value) {
    return t('auth.errors.required')
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim())) {
    return t('auth.errors.invalidEmail')
  }
  return null
}

function errorMessage(cause: unknown): string {
  if (cause instanceof ApiError) {
    if (cause.code === 'invalid_credentials') {
      return t('auth.errors.invalidCredentials')
    }
    if (cause.code === 'validation_failed') {
      return t('auth.errors.validation')
    }
    if (cause.code === 'network_error') {
      return t('auth.errors.network')
    }
  }
  return t('auth.errors.generic')
}

async function onSubmit(): Promise<void> {
  if (submitting.value) {
    return
  }
  const validationError = validate()
  if (validationError) {
    error.value = validationError
    return
  }

  submitting.value = true
  error.value = null
  try {
    await login(api, {
      email: email.value.trim(),
      password: password.value
    })
    emit('success')
  } catch (cause) {
    error.value = errorMessage(cause)
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <form class="flex flex-col gap-5" novalidate @submit.prevent="onSubmit">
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
