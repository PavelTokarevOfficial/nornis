<script setup lang="ts">
import { getInitials } from '~~/shared/lib'
import { Avatar, AvatarFallback, AvatarGroup, AvatarGroupCount } from '~~/shared/ui'
import { useMemberAvatars } from '../model/memberAvatars'
import type { ProjectMemberSummary, ProjectMemberUser } from '../model/types'

const props = defineProps<{
  owner: ProjectMemberUser
  members: ProjectMemberSummary[]
  limit?: number
}>()

const { visible, rest } = useMemberAvatars(
  () => props.owner,
  () => props.members,
  () => props.limit
)
</script>

<template>
  <AvatarGroup>
    <Avatar v-for="person in visible" :key="person.id" size="sm" :title="person.nickname">
      <AvatarFallback class="text-xs">{{ getInitials(person.nickname) }}</AvatarFallback>
    </Avatar>
    <AvatarGroupCount v-if="rest > 0">+{{ rest }}</AvatarGroupCount>
  </AvatarGroup>
</template>
