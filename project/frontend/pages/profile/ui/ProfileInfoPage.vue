<script setup lang="ts">
import { ProfileShell } from '~~/widgets/app-shell'
import { useProfileInfoPage } from '../model/useProfileInfoPage'
import ChangePasswordForm from './ChangePasswordForm.vue'
import ProfileInfoForm from './ProfileInfoForm.vue'

const { t, user } = useProfileInfoPage()
</script>

<template>
  <div v-if="user">
    <ProfileShell>
      <div class="flex flex-col gap-6">
        <div>
          <h1 class="text-2xl font-semibold tracking-tight">{{ t('profile.title') }}</h1>
          <p class="mt-1 text-sm text-muted-foreground">{{ t('profile.description') }}</p>
        </div>

        <ProfileInfoForm :user="user" />
        <ChangePasswordForm />
      </div>
    </ProfileShell>
  </div>
</template>
