import { syncCurrentUser } from '~~/features/auth'
import { useApi } from '~~/shared/api'
import { useAuthSession } from '~~/shared/session'

export default defineNuxtPlugin(() => {
  const session = useAuthSession()
  if (!session.value) {
    return
  }

  const api = useApi()
  void syncCurrentUser(api).catch(() => {
    // Keep the cached session on network failures; rejected auth clears it in the API client.
  })
})
