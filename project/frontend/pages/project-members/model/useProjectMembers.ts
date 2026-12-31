import { toTypedSchema } from '@vee-validate/zod'
import { onBeforeUnmount, ref, watch } from 'vue'
import { useForm } from 'vee-validate'
import {
  addProjectMember,
  listProjectMembers,
  removeProjectMember,
  searchUsers,
  updateProjectMember,
  type ProjectMemberSummary,
  type ProjectMembersResponse,
  type UserSearchResult
} from '~~/entities/project'
import { ApiError, useApi } from '~~/shared/api'
import { addProjectMemberSchema } from './schema'

export function useProjectMembers(slug: () => string) {
  const { t } = useI18n()
  const api = useApi()
  const data = ref<ProjectMembersResponse | null>(null)
  const loading = ref(true)
  const loadError = ref<string | null>(null)
  const actionError = ref<string | null>(null)
  const busyUserId = ref<number | null>(null)
  const suggestions = ref<UserSearchResult[]>([])
  let searchTimer: ReturnType<typeof setTimeout> | null = null
  let searchGeneration = 0
  let pickedNickname: string | null = null

  const { handleSubmit, isSubmitting, resetForm, setErrors, setFieldValue, values } = useForm({
    validationSchema: toTypedSchema(addProjectMemberSchema(t)),
    initialValues: {
      nickname: '',
      permission: 'READ'
    }
  })

  function genericError(cause: unknown): string {
    if (cause instanceof ApiError) {
      if (cause.code === 'network_error') {
        return t('projects.errors.network')
      }
      if (cause.code === 'validation_failed') {
        return t('projects.errors.validation')
      }
    }
    return t('projects.errors.generic')
  }

  async function load(): Promise<void> {
    loading.value = true
    loadError.value = null
    try {
      data.value = await listProjectMembers(api, slug())
    } catch (cause) {
      loadError.value = genericError(cause)
    } finally {
      loading.value = false
    }
  }

  watch(slug, load, { immediate: true })

  watch(
    () => values.nickname,
    (nickname) => {
      if (searchTimer) {
        clearTimeout(searchTimer)
      }
      const term = (nickname ?? '').trim()
      const generation = ++searchGeneration
      if (!term || term === pickedNickname) {
        suggestions.value = []
        return
      }
      pickedNickname = null
      searchTimer = setTimeout(async () => {
        try {
          const result = await searchUsers(api, term)
          if (generation === searchGeneration) {
            suggestions.value = result
          }
        } catch {
          if (generation === searchGeneration) {
            suggestions.value = []
          }
        }
      }, 250)
    }
  )

  onBeforeUnmount(() => {
    if (searchTimer) {
      clearTimeout(searchTimer)
    }
    searchGeneration += 1
  })

  function selectSuggestion(user: UserSearchResult): void {
    pickedNickname = user.nickname
    void setFieldValue('nickname', user.nickname)
    suggestions.value = []
  }

  const submit = handleSubmit(async (formValues) => {
    actionError.value = null
    try {
      const added = await addProjectMember(api, slug(), {
        nickname: formValues.nickname.toLowerCase(),
        permission: formValues.permission
      })
      if (data.value) {
        data.value.members = [...data.value.members, added]
      }
      resetForm()
      suggestions.value = []
    } catch (cause) {
      if (cause instanceof ApiError) {
        if (cause.code === 'user_not_found') {
          setErrors({ nickname: t('projects.members.errors.userNotFound') })
          return
        }
        if (cause.code === 'member_exists') {
          setErrors({ nickname: t('projects.members.errors.memberExists') })
          return
        }
        if (cause.code === 'owner_cannot_be_member') {
          setErrors({ nickname: t('projects.members.errors.ownerCannotBeMember') })
          return
        }
      }
      actionError.value = genericError(cause)
    }
  })

  async function changePermission(
    member: ProjectMemberSummary,
    nextPermission: unknown
  ): Promise<void> {
    if (nextPermission !== 'READ' && nextPermission !== 'EDIT') {
      return
    }
    if (nextPermission === member.permission || busyUserId.value !== null) {
      return
    }
    actionError.value = null
    const previous = member.permission
    member.permission = nextPermission
    busyUserId.value = member.userId
    try {
      const updated = await updateProjectMember(api, slug(), member.userId, nextPermission)
      member.permission = updated.permission
    } catch (cause) {
      member.permission = previous
      actionError.value = genericError(cause)
    } finally {
      busyUserId.value = null
    }
  }

  async function removeMember(member: ProjectMemberSummary): Promise<void> {
    if (busyUserId.value !== null) {
      return
    }
    actionError.value = null
    busyUserId.value = member.userId
    try {
      await removeProjectMember(api, slug(), member.userId)
      if (data.value) {
        data.value.members = data.value.members.filter((entry) => entry.userId !== member.userId)
      }
    } catch (cause) {
      actionError.value = genericError(cause)
    } finally {
      busyUserId.value = null
    }
  }

  return {
    t,
    data,
    loading,
    loadError,
    actionError,
    busyUserId,
    suggestions,
    isSubmitting,
    submit,
    selectSuggestion,
    changePermission,
    removeMember
  }
}
