import { ref } from 'vue'
import { useApi } from '~~/shared/api'
import { logout } from './auth'

export function useLogout() {
  const api = useApi()
  const submitting = ref(false)

  async function submit(): Promise<void> {
    if (submitting.value) {
      return
    }
    submitting.value = true
    try {
      await logout(api)
    } finally {
      submitting.value = false
    }
  }

  return { submitting, logout: submit }
}
