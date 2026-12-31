import { computed } from 'vue'
import type { ProjectMemberSummary, ProjectMemberUser } from './types'

export function useMemberAvatars(
  owner: () => ProjectMemberUser,
  members: () => ProjectMemberSummary[],
  limit: () => number | undefined
) {
  const people = computed(() => {
    const entries = [
      { id: owner().id, nickname: owner().nickname },
      ...members().map((member) => ({
        id: member.userId,
        nickname: member.nickname
      }))
    ]
    return entries.filter(
      (entry, index, all) => all.findIndex((candidate) => candidate.id === entry.id) === index
    )
  })

  const visible = computed(() => people.value.slice(0, limit() ?? 4))
  const rest = computed(() => Math.max(0, people.value.length - visible.value.length))

  return { visible, rest }
}
