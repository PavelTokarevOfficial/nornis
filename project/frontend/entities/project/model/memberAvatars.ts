import { computed } from 'vue'
import type { ProjectMemberSummary, ProjectMemberUser } from './types'

export function useMemberAvatars(
  owner: () => ProjectMemberUser,
  members: () => ProjectMemberSummary[],
  limit: () => number | undefined
) {
  const people = computed(() => {
    const entries = [
      {
        id: owner().id,
        nickname: owner().nickname,
        avatarUrl: owner().avatarUrl
      },
      ...members().map((member) => ({
        id: member.userId,
        nickname: member.nickname,
        avatarUrl: member.avatarUrl
      }))
    ]
    return entries.filter(
      (entry, index, all) => all.findIndex((candidate) => candidate.id === entry.id) === index
    )
  })

  const visible = computed(() => people.value.slice(0, limit() ?? 4))
  const hidden = computed(() => people.value.slice(visible.value.length))
  const rest = computed(() => hidden.value.length)

  return { visible, hidden, rest }
}
