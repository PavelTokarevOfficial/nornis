<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { getInitials } from '~~/shared/lib'
import Avatar from './Avatar.vue'
import AvatarFallback from './AvatarFallback.vue'
import AvatarImage from './AvatarImage.vue'
import type { AvatarVariants } from '.'
import { useUserAvatar } from './useUserAvatar'

const props = defineProps<{
  nickname: string
  avatarUrl?: string | null
  size?: AvatarVariants['size']
  class?: HTMLAttributes['class']
}>()

const { objectUrl } = useUserAvatar(() => props.avatarUrl)
</script>

<template>
  <Avatar :size="size" :class="props.class">
    <AvatarImage v-if="objectUrl" :src="objectUrl" :alt="nickname" />
    <AvatarFallback>{{ getInitials(nickname) }}</AvatarFallback>
  </Avatar>
</template>
