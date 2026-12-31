<script setup lang="ts">
import { ImagePlus } from '@lucide/vue'
import { AVATAR_ACCEPT } from '../model/avatar'
import { Alert, AlertDescription, Button, UserAvatar } from '~~/shared/ui'
import { useAvatarEditor } from '../model/useAvatarEditor'
import AvatarCropDialog from './AvatarCropDialog.vue'

const props = defineProps<{
  nickname: string
  avatarUrl: string | null
}>()

const {
  t,
  dialogOpen,
  sourceUrl,
  saving,
  error,
  successMessage,
  onOpenChange,
  onFileChange,
  confirm
} = useAvatarEditor()
</script>

<template>
  <div class="flex flex-col gap-3">
    <p class="text-sm font-medium">{{ t('profile.avatar.label') }}</p>
    <div class="flex flex-col gap-4 sm:flex-row sm:items-center">
      <UserAvatar
        :nickname="props.nickname"
        :avatar-url="props.avatarUrl"
        class="size-20"
      />
      <div class="flex flex-col gap-2">
        <input
          id="profile-avatar-input"
          type="file"
          :accept="AVATAR_ACCEPT"
          class="sr-only"
          @change="onFileChange"
        />
        <div>
          <Button type="button" variant="outline" as-child>
            <label for="profile-avatar-input" class="cursor-pointer">
              <ImagePlus />
              {{ t('profile.avatar.change') }}
            </label>
          </Button>
        </div>
        <p class="text-sm text-muted-foreground">{{ t('profile.avatar.help') }}</p>
      </div>
    </div>

    <Alert v-if="successMessage">
      <AlertDescription>{{ successMessage }}</AlertDescription>
    </Alert>
    <Alert v-if="error && !dialogOpen" variant="destructive">
      <AlertDescription>{{ error }}</AlertDescription>
    </Alert>

    <AvatarCropDialog
      :open="dialogOpen"
      :source-url="sourceUrl"
      :saving="saving"
      :error="error"
      @update:open="onOpenChange"
      @confirm="confirm"
    />
  </div>
</template>
