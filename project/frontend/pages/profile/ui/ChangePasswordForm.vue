<script setup lang="ts">
import {
  Alert,
  AlertDescription,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input
} from '~~/shared/ui'
import { useChangePasswordForm } from '../model/useChangePasswordForm'

const { t, submitError, successMessage, isSubmitting, submit } = useChangePasswordForm()
</script>

<template>
  <Card>
    <CardHeader>
      <CardTitle>{{ t('profile.password.title') }}</CardTitle>
      <CardDescription>{{ t('profile.password.description') }}</CardDescription>
    </CardHeader>
    <CardContent>
      <form class="flex max-w-2xl flex-col gap-5" @submit="submit">
        <Alert v-if="successMessage">
          <AlertDescription>{{ successMessage }}</AlertDescription>
        </Alert>
        <Alert v-if="submitError" variant="destructive">
          <AlertDescription>{{ submitError }}</AlertDescription>
        </Alert>

        <FormField v-slot="{ componentField }" name="password">
          <FormItem>
            <FormLabel>{{ t('profile.password.new') }}</FormLabel>
            <FormControl>
              <Input
                v-bind="componentField"
                type="password"
                :placeholder="t('profile.password.newPlaceholder')"
                autocomplete="new-password"
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        </FormField>

        <FormField v-slot="{ componentField }" name="confirmPassword">
          <FormItem>
            <FormLabel>{{ t('profile.password.confirm') }}</FormLabel>
            <FormControl>
              <Input
                v-bind="componentField"
                type="password"
                :placeholder="t('profile.password.confirmPlaceholder')"
                autocomplete="new-password"
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        </FormField>

        <div>
          <Button type="submit" :disabled="isSubmitting" :aria-busy="isSubmitting">
            {{ isSubmitting ? t('profile.password.submitting') : t('profile.password.submit') }}
          </Button>
        </div>
      </form>
    </CardContent>
  </Card>
</template>
