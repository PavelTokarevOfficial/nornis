<script setup lang="ts">
import {
  AvatarGroup,
  AvatarGroupCount,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
  UserAvatar
} from '~~/shared/ui'
import { useMemberAvatars } from '../model/memberAvatars'
import type { ProjectMemberSummary, ProjectMemberUser } from '../model/types'

const props = defineProps<{
  owner: ProjectMemberUser
  members: ProjectMemberSummary[]
  limit?: number
}>()

const { visible, hidden, rest } = useMemberAvatars(
  () => props.owner,
  () => props.members,
  () => props.limit
)
</script>

<template>
  <TooltipProvider>
    <AvatarGroup>
      <Tooltip v-for="person in visible" :key="person.id">
        <TooltipTrigger as-child>
          <span class="inline-flex shrink-0 rounded-full" :aria-label="person.nickname">
            <UserAvatar
              :nickname="person.nickname"
              :avatar-url="person.avatarUrl"
              size="sm"
              class="ring-2 ring-background"
            />
          </span>
        </TooltipTrigger>
        <TooltipContent side="top">{{ person.nickname }}</TooltipContent>
      </Tooltip>
      <Tooltip v-if="rest > 0">
        <TooltipTrigger as-child>
          <span class="inline-flex shrink-0 rounded-full">
            <AvatarGroupCount>+{{ rest }}</AvatarGroupCount>
          </span>
        </TooltipTrigger>
        <TooltipContent side="top">
          {{ hidden.map((person) => person.nickname).join(', ') }}
        </TooltipContent>
      </Tooltip>
    </AvatarGroup>
  </TooltipProvider>
</template>
