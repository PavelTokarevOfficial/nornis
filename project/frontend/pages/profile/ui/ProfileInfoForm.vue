<script setup lang="ts">
import type { AuthUser } from '~~/shared/session'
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
  Input,
  Label
} from '~~/shared/ui'
import { useProfileInfoForm } from '../model/useProfileInfoForm'
import AvatarEditor from './AvatarEditor.vue'

const props = defineProps<{
  user: AuthUser
}>()

const { t, submitError, successMessage, isSubmitting, emailChanged, submit } =
  useProfileInfoForm(() => props.user)
</script>

<template>
  <Card>
    <CardHeader>
      <CardTitle>{{ t('profile.info.title') }}</CardTitle>
      <CardDescription>{{ t('profile.info.description') }}</CardDescription>
    </CardHeader>
    <CardContent>
      <form class="flex max-w-2xl flex-col gap-5" @submit="submit">
        <AvatarEditor :nickname="user.nickname" :avatar-url="user.avatarUrl" />

        <Alert v-if="successMessage">
          <AlertDescription>{{ successMessage }}</AlertDescription>
        </Alert>
        <Alert v-if="submitError" variant="destructive">
          <AlertDescription>{{ submitError }}</AlertDescription>
        </Alert>

        <FormField v-slot="{ componentField }" name="nickname">
          <FormItem>
            <FormLabel>{{ t('profile.info.nickname') }}</FormLabel>
            <FormControl>
              <Input
                v-bind="componentField"
                :placeholder="t('profile.info.nicknamePlaceholder')"
                autocomplete="nickname"
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        </FormField>

        <FormField v-slot="{ componentField }" name="email">
          <FormItem>
            <FormLabel>{{ t('profile.info.email') }}</FormLabel>
            <FormControl>
              <Input
                v-bind="componentField"
                type="email"
                :placeholder="t('profile.info.emailPlaceholder')"
                autocomplete="email"
              />
            </FormControl>
            <p class="text-sm text-muted-foreground">{{ t('profile.info.emailHelp') }}</p>
            <FormMessage />
          </FormItem>
        </FormField>

        <FormField v-if="emailChanged" v-slot="{ componentField }" name="currentPassword">
          <FormItem>
            <FormLabel>{{ t('profile.info.currentPassword') }}</FormLabel>
            <FormControl>
              <Input
                v-bind="componentField"
                type="password"
                :placeholder="t('profile.info.currentPasswordPlaceholder')"
                autocomplete="current-password"
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        </FormField>

        <div class="grid gap-2">
          <Label>{{ t('profile.info.role') }}</Label>
          <div
            class="flex h-9 items-center rounded-md border border-input bg-muted/50 px-2.5 text-sm"
          >
            {{ t(`auth.roles.${user.role}`) }}
          </div>
          <p class="text-sm text-muted-foreground">{{ t('profile.info.roleHelp') }}</p>
        </div>

        <div>
          <Button type="submit" :disabled="isSubmitting" :aria-busy="isSubmitting">
            {{ isSubmitting ? t('profile.info.saving') : t('profile.info.save') }}
          </Button>
        </div>
      </form>
    </CardContent>
  </Card>
</template>
