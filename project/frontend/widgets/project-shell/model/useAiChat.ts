import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  flushActiveDocumentDraft,
  getDocumentDisplayTitle,
  useDocumentTreeStore
} from '~~/entities/document'
import type { ProjectDetail } from '~~/entities/project'
import { ApiError, useApi } from '~~/shared/api'
import {
  approveAiImage,
  createAiChat,
  deleteAiChat,
  getAiChat,
  listAiChats,
  listAiModels,
  rejectAiImage,
  sendAiMessage,
  updateAiChat
} from '../api/aiChat.api'
import type {
  AiChatSummary,
  AiImageGenerationActionResponse,
  AiMessage,
  AiModel,
  AiStreamEvent,
  AiToolStep
} from './aiChat.types'

const KNOWN_TOOL_NAMES = new Set([
  'list_documents',
  'get_document',
  'create_document',
  'update_document',
  'delete_document',
  'generate_image'
])

const MUTATING_TOOL_NAMES = new Set(['create_document', 'update_document', 'delete_document'])

const KNOWN_TOOL_ERRORS = new Set([
  'document_not_found',
  'document_parent_not_found',
  'document_parent_required',
  'document_parent_invalid',
  'document_system_protected',
  'document_type_not_allowed',
  'document_dates_invalid',
  'edit_forbidden',
  'validation_failed',
  'image_generation_rejected',
  'image_generation_failed',
  'invalid_document_image_type',
  'document_image_too_large',
  'ai_image_model_not_configured'
])

function parseDocumentId(value: unknown): number | null {
  if (typeof value !== 'string' || value.trim().length === 0) {
    return null
  }
  if (!/^-?\d+$/.test(value.trim())) {
    return null
  }
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed !== 0 ? parsed : null
}

function sortChats(chats: AiChatSummary[]): AiChatSummary[] {
  return [...chats].sort(
    (left, right) => new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime()
  )
}

function upsertStep(steps: AiToolStep[], step: AiToolStep): AiToolStep[] {
  const index = steps.findIndex((entry) => entry.id === step.id)
  if (index === -1) {
    return [...steps, step]
  }
  const next = [...steps]
  next[index] = step
  return next
}

export function useAiChat(project: () => ProjectDetail) {
  const { t } = useI18n()
  const route = useRoute()
  const localePath = useLocalePath()
  const api = useApi()
  const store = useDocumentTreeStore()

  const canUse = computed(() => project().isOwner || project().myPermission === 'EDIT')
  const slug = computed(() => project().slug)

  const open = ref(false)
  const showChatList = ref(true)
  const chats = ref<AiChatSummary[]>([])
  const chatsLoading = ref(false)
  const chatsLoaded = ref(false)
  const chatsError = ref<string | null>(null)
  const models = ref<AiModel[]>([])
  const modelsLoading = ref(false)
  const modelsLoaded = ref(false)
  const modelsError = ref<string | null>(null)
  const updatingModel = ref(false)
  const settingsOpen = ref(false)
  const imageAction = ref<{ generationId: number; action: 'approve' | 'reject' } | null>(null)
  const activeChatId = ref<number | null>(null)
  const messages = ref<AiMessage[]>([])
  const messagesLoading = ref(false)
  const messagesError = ref<string | null>(null)
  const sending = ref(false)
  const assistantDelivered = ref(false)
  const draft = ref('')
  const streamingText = ref('')
  const streamingReasoning = ref('')
  const streamingSteps = ref<AiToolStep[]>([])
  const actionError = ref<string | null>(null)

  const deleteOpen = ref(false)
  const deleteTargetId = ref<number | null>(null)
  const deleteError = ref<string | null>(null)
  const deleteSubmitting = ref(false)

  let chatsGeneration = 0
  let messagesGeneration = 0
  let modelsGeneration = 0
  let abortController: AbortController | null = null

  const activeChat = computed(
    () => chats.value.find((chat) => chat.id === activeChatId.value) ?? null
  )
  const textModels = computed(() => models.value.filter((model) => model.type === 'TEXT'))
  const imageModels = computed(() => models.value.filter((model) => model.type === 'IMAGE'))
  const defaultModel = computed(
    () => textModels.value.find((model) => model.isDefault) ?? textModels.value[0] ?? null
  )
  const defaultImageModel = computed(
    () => imageModels.value.find((model) => model.isDefault) ?? imageModels.value[0] ?? null
  )
  const selectedModelId = computed(
    () => activeChat.value?.modelId ?? defaultModel.value?.id ?? null
  )
  const selectedImageModelId = computed(
    () => activeChat.value?.imageModelId ?? defaultImageModel.value?.id ?? null
  )
  const selectedModel = computed(
    () => textModels.value.find((model) => model.id === selectedModelId.value) ?? null
  )
  const selectedImageModel = computed(
    () => imageModels.value.find((model) => model.id === selectedImageModelId.value) ?? null
  )
  const deleteTarget = computed(
    () => chats.value.find((chat) => chat.id === deleteTargetId.value) ?? null
  )
  const activeDocumentId = computed(() => parseDocumentId(route.params.documentId))
  const activeDocumentLabel = computed(() => {
    const documentId = activeDocumentId.value
    if (documentId === null) {
      return null
    }
    const summary = store.findSummary(documentId)
    return summary ? getDocumentDisplayTitle(summary, t) : `#${documentId}`
  })
  const canSend = computed(() => draft.value.trim().length > 0 && !sending.value && canUse.value)

  function mapErrorCode(code: string): string | null {
    const keys: Record<string, string> = {
      network_error: 'ai.errors.network',
      edit_forbidden: 'ai.errors.editForbidden',
      project_not_found: 'ai.errors.projectNotFound',
      ai_chat_not_found: 'ai.errors.chatNotFound',
      ai_not_configured: 'ai.errors.notConfigured',
      ai_model_not_found: 'ai.errors.modelNotFound',
      ai_model_not_configured: 'ai.errors.modelNotConfigured',
      ai_image_model_not_configured: 'ai.errors.imageModelNotConfigured',
      ai_model_type_mismatch: 'ai.errors.modelTypeMismatch',
      ai_image_generation_not_found: 'ai.errors.imageGenerationNotFound',
      ai_image_generation_not_pending: 'ai.errors.imageGenerationNotPending',
      image_generation_failed: 'ai.errors.imageGenerationFailed',
      image_generation_rejected: 'ai.errors.imageGenerationRejected',
      ai_provider_unavailable: 'ai.errors.providerUnavailable',
      ai_provider_error: 'ai.errors.providerError',
      ai_tool_limit: 'ai.errors.toolLimit',
      ai_empty_response: 'ai.errors.emptyResponse',
      validation_failed: 'ai.errors.validation',
      stream_error: 'ai.errors.stream'
    }
    const key = keys[code]
    return key ? t(key) : null
  }

  function describeError(cause: unknown, fallbackKey: string): string {
    if (cause instanceof ApiError) {
      const mapped = mapErrorCode(cause.code)
      if (mapped) {
        return mapped
      }
    }
    return t(fallbackKey)
  }

  function upsertChat(chat: AiChatSummary): void {
    const index = chats.value.findIndex((entry) => entry.id === chat.id)
    if (index === -1) {
      chats.value = sortChats([...chats.value, chat])
      return
    }
    const next = [...chats.value]
    next[index] = chat
    chats.value = sortChats(next)
  }

  function resetState(): void {
    abortController?.abort()
    abortController = null
    chatsGeneration += 1
    messagesGeneration += 1
    modelsGeneration += 1
    showChatList.value = true
    chats.value = []
    chatsLoaded.value = false
    chatsLoading.value = false
    chatsError.value = null
    models.value = []
    modelsLoaded.value = false
    modelsLoading.value = false
    modelsError.value = null
    updatingModel.value = false
    settingsOpen.value = false
    imageAction.value = null
    activeChatId.value = null
    messages.value = []
    messagesLoading.value = false
    messagesError.value = null
    sending.value = false
    assistantDelivered.value = false
    draft.value = ''
    streamingText.value = ''
    streamingReasoning.value = ''
    streamingSteps.value = []
    actionError.value = null
    deleteOpen.value = false
    deleteTargetId.value = null
    deleteError.value = null
    deleteSubmitting.value = false
  }

  async function selectChat(chatId: number): Promise<void> {
    if (sending.value) {
      return
    }
    showChatList.value = false
    settingsOpen.value = false
    const generation = ++messagesGeneration
    activeChatId.value = chatId
    messages.value = []
    messagesLoading.value = true
    messagesError.value = null
    actionError.value = null
    streamingText.value = ''
    streamingReasoning.value = ''
    streamingSteps.value = []
    try {
      const detail = await getAiChat(api, slug.value, chatId)
      if (generation !== messagesGeneration) {
        return
      }
      messages.value = detail.messages
      upsertChat({
        id: detail.id,
        projectId: detail.projectId,
        modelId: detail.modelId,
        imageModelId: detail.imageModelId,
        title: detail.title,
        createdAt: detail.createdAt,
        updatedAt: detail.updatedAt
      })
    } catch (cause) {
      if (generation !== messagesGeneration) {
        return
      }
      if (cause instanceof ApiError && cause.code === 'ai_chat_not_found') {
        chats.value = chats.value.filter((chat) => chat.id !== chatId)
        activeChatId.value = null
        messages.value = []
        showChatList.value = true
        actionError.value = t('ai.errors.chatNotFound')
        return
      }
      messagesError.value = describeError(cause, 'ai.errors.loadMessages')
    } finally {
      if (generation === messagesGeneration) {
        messagesLoading.value = false
      }
    }
  }

  async function loadChats(): Promise<void> {
    if (!canUse.value) {
      return
    }
    const generation = ++chatsGeneration
    chatsLoading.value = true
    chatsError.value = null
    try {
      const list = await listAiChats(api, slug.value)
      if (generation !== chatsGeneration) {
        return
      }
      chats.value = sortChats(list)
      chatsLoaded.value = true
      if (
        activeChatId.value !== null &&
        !chats.value.some((chat) => chat.id === activeChatId.value)
      ) {
        activeChatId.value = null
        messages.value = []
      }
    } catch (cause) {
      if (generation !== chatsGeneration) {
        return
      }
      chatsError.value = describeError(cause, 'ai.errors.loadChats')
    } finally {
      if (generation === chatsGeneration) {
        chatsLoading.value = false
      }
    }
  }

  async function loadModels(): Promise<void> {
    if (!canUse.value) {
      return
    }
    const generation = ++modelsGeneration
    modelsLoading.value = true
    modelsError.value = null
    try {
      const list = await listAiModels(api, slug.value)
      if (generation !== modelsGeneration) {
        return
      }
      models.value = list
      modelsLoaded.value = true
    } catch (cause) {
      if (generation !== modelsGeneration) {
        return
      }
      modelsError.value = describeError(cause, 'ai.errors.loadModels')
    } finally {
      if (generation === modelsGeneration) {
        modelsLoading.value = false
      }
    }
  }

  function openPanel(): void {
    if (!canUse.value) {
      return
    }
    open.value = true
    if (!chatsLoaded.value && !chatsLoading.value) {
      void loadChats()
    }
    if (!modelsLoaded.value && !modelsLoading.value) {
      void loadModels()
    }
  }

  function closePanel(): void {
    open.value = false
  }

  function togglePanel(): void {
    if (open.value) {
      closePanel()
    } else {
      openPanel()
    }
  }

  function openChatList(): void {
    if (sending.value) {
      return
    }
    messagesGeneration += 1
    messagesLoading.value = false
    actionError.value = null
    settingsOpen.value = false
    showChatList.value = true
  }

  async function createChatInternal(): Promise<AiChatSummary> {
    const created = await createAiChat(api, slug.value)
    upsertChat(created)
    messagesGeneration += 1
    showChatList.value = false
    settingsOpen.value = false
    activeChatId.value = created.id
    messages.value = []
    messagesError.value = null
    messagesLoading.value = false
    actionError.value = null
    streamingText.value = ''
    streamingReasoning.value = ''
    streamingSteps.value = []
    return created
  }

  async function createChat(): Promise<void> {
    if (sending.value || !canUse.value) {
      return
    }
    actionError.value = null
    try {
      await createChatInternal()
    } catch (cause) {
      actionError.value = describeError(cause, 'ai.errors.createChat')
    }
  }

  function toggleSettings(): void {
    settingsOpen.value = !settingsOpen.value
  }

  async function changeModelSelection(type: 'TEXT' | 'IMAGE', nextModelId: unknown): Promise<void> {
    if (typeof nextModelId !== 'string' && typeof nextModelId !== 'number') {
      return
    }
    const modelId = Number(nextModelId)
    if (!Number.isInteger(modelId) || modelId <= 0) {
      return
    }
    if (sending.value || updatingModel.value) {
      return
    }
    const chat = activeChat.value
    if (!chat) {
      return
    }
    const model = models.value.find((entry) => entry.id === modelId && entry.type === type)
    if (!model) {
      return
    }
    if (type === 'TEXT' && chat.modelId === modelId) {
      return
    }
    if (type === 'IMAGE' && chat.imageModelId === modelId) {
      return
    }
    actionError.value = null
    updatingModel.value = true
    try {
      const updated = await updateAiChat(
        api,
        slug.value,
        chat.id,
        type === 'TEXT' ? { modelId } : { imageModelId: modelId }
      )
      upsertChat(updated)
    } catch (cause) {
      actionError.value = describeError(cause, 'ai.errors.updateModel')
    } finally {
      updatingModel.value = false
    }
  }

  function changeTextModel(nextModelId: unknown): Promise<void> {
    return changeModelSelection('TEXT', nextModelId)
  }

  function changeImageModel(nextModelId: unknown): Promise<void> {
    return changeModelSelection('IMAGE', nextModelId)
  }

  function applyImageActionResult(result: AiImageGenerationActionResponse): void {
    const message = result.message
    if (!message) {
      return
    }
    const index = messages.value.findIndex((entry) => entry.id === message.id)
    if (index === -1) {
      return
    }
    const next = [...messages.value]
    next[index] = message
    messages.value = next
  }

  async function reloadActiveChat(chatId: number): Promise<void> {
    try {
      const detail = await getAiChat(api, slug.value, chatId)
      if (activeChatId.value !== chatId) {
        return
      }
      messages.value = detail.messages
      upsertChat({
        id: detail.id,
        projectId: detail.projectId,
        modelId: detail.modelId,
        imageModelId: detail.imageModelId,
        title: detail.title,
        createdAt: detail.createdAt,
        updatedAt: detail.updatedAt
      })
    } catch (cause) {
      console.error('Failed to reload AI chat after image action', cause)
    }
  }

  async function refreshDocumentAfterImage(documentId: number | undefined): Promise<void> {
    if (documentId === undefined) {
      return
    }
    try {
      await store.load(api, slug.value, { force: true })
    } catch (cause) {
      console.error('Failed to refresh documents after AI image generation', cause)
      return
    }
    if (activeDocumentId.value === documentId) {
      store.requestDocumentReload(documentId)
    }
  }

  async function handleImageAction(step: AiToolStep, action: 'approve' | 'reject'): Promise<void> {
    const generationId = step.result?.generationId
    const chatId = activeChatId.value
    if (
      generationId === undefined ||
      chatId === null ||
      sending.value ||
      imageAction.value !== null
    ) {
      return
    }
    actionError.value = null
    imageAction.value = { generationId, action }
    try {
      const result =
        action === 'approve'
          ? await approveAiImage(api, slug.value, chatId, generationId)
          : await rejectAiImage(api, slug.value, chatId, generationId)
      applyImageActionResult(result)
      if (action === 'approve') {
        await refreshDocumentAfterImage(result.generation.documentId)
      }
    } catch (cause) {
      actionError.value = describeError(
        cause,
        action === 'approve' ? 'ai.errors.imageGenerationFailed' : 'ai.errors.rejectImage'
      )
      await reloadActiveChat(chatId)
    } finally {
      if (imageAction.value?.generationId === generationId) {
        imageAction.value = null
      }
    }
  }

  function approveImage(step: AiToolStep): Promise<void> {
    return handleImageAction(step, 'approve')
  }

  function rejectImage(step: AiToolStep): Promise<void> {
    return handleImageAction(step, 'reject')
  }

  function openDeleteChat(chatId: number): void {
    if (sending.value) {
      return
    }
    deleteTargetId.value = chatId
    deleteError.value = null
    deleteOpen.value = true
  }

  async function confirmDeleteChat(): Promise<void> {
    const targetId = deleteTargetId.value
    if (targetId === null || deleteSubmitting.value) {
      return
    }
    deleteError.value = null
    deleteSubmitting.value = true
    try {
      await deleteAiChat(api, slug.value, targetId)
      const wasActive = activeChatId.value === targetId
      chats.value = chats.value.filter((chat) => chat.id !== targetId)
      deleteOpen.value = false
      deleteTargetId.value = null
      if (wasActive) {
        messagesGeneration += 1
        activeChatId.value = null
        messages.value = []
        messagesError.value = null
        showChatList.value = true
      }
    } catch (cause) {
      deleteError.value = describeError(cause, 'ai.errors.deleteChat')
    } finally {
      deleteSubmitting.value = false
    }
  }

  function stepTitle(step: AiToolStep): string {
    if (step.result?.title) {
      return step.result.title
    }
    if (step.input.title) {
      return step.input.title
    }
    if (step.input.documentId) {
      return `#${step.input.documentId}`
    }
    return ''
  }

  function toolStepLabel(step: AiToolStep): string {
    const status =
      step.status === 'running' || step.status === 'pending'
        ? step.status
        : step.status === 'done'
          ? 'done'
          : 'error'
    const tool = KNOWN_TOOL_NAMES.has(step.name) ? step.name : 'unknown'
    return t(`ai.tools.${tool}.${status}`, { title: stepTitle(step) })
  }

  function toolStepError(step: AiToolStep): string | null {
    if (step.status !== 'error' || !step.error) {
      return null
    }
    const code = step.error.code
    return KNOWN_TOOL_ERRORS.has(code) ? t(`ai.toolErrors.${code}`) : t('ai.toolErrors.unknown')
  }

  function toolStepDocumentPath(step: AiToolStep): string | null {
    if (
      step.status !== 'done' ||
      (step.name !== 'create_document' &&
        step.name !== 'update_document' &&
        step.name !== 'generate_image') ||
      !step.result?.documentId
    ) {
      return null
    }
    return localePath(`/app/project/${slug.value}/docs/${step.result.documentId}`)
  }

  async function syncDocumentsAfterTool(step: AiToolStep): Promise<void> {
    if (step.status !== 'done' || !MUTATING_TOOL_NAMES.has(step.name)) {
      return
    }
    const projectSlug = slug.value
    try {
      await store.load(api, projectSlug, { force: true })
    } catch (cause) {
      console.error('Failed to refresh documents after AI tool call', cause)
      return
    }
    const documentId = step.result?.documentId
    if (step.name === 'update_document' && documentId && activeDocumentId.value === documentId) {
      store.requestDocumentReload(documentId)
    }
    if (step.name === 'delete_document') {
      const currentDocumentId = activeDocumentId.value
      if (currentDocumentId !== null && !store.findSummary(currentDocumentId)) {
        await navigateTo(localePath(`/app/project/${projectSlug}`))
      }
    }
  }

  async function handleStreamEvent(event: AiStreamEvent): Promise<void> {
    if (event.type === 'chat_updated') {
      upsertChat(event.chat)
      return
    }
    if (event.type === 'user_message') {
      if (!messages.value.some((message) => message.id === event.message.id)) {
        messages.value = [...messages.value, event.message]
      }
      return
    }
    if (event.type === 'reasoning_delta') {
      streamingReasoning.value += event.delta
      return
    }
    if (event.type === 'assistant_delta') {
      streamingText.value += event.delta
      return
    }
    if (event.type === 'tool_start') {
      streamingSteps.value = upsertStep(streamingSteps.value, event.step)
      return
    }
    if (event.type === 'tool_end') {
      streamingSteps.value = upsertStep(streamingSteps.value, event.step)
      await syncDocumentsAfterTool(event.step)
      return
    }
    if (event.type === 'assistant_message') {
      if (!messages.value.some((message) => message.id === event.message.id)) {
        messages.value = [...messages.value, event.message]
      }
      assistantDelivered.value = true
      streamingText.value = ''
      streamingReasoning.value = ''
      streamingSteps.value = []
      return
    }
    if (event.type === 'error') {
      actionError.value = mapErrorCode(event.error.code) ?? t('ai.errors.generic')
    }
  }

  async function send(): Promise<void> {
    const text = draft.value.trim()
    if (!text || sending.value || !canUse.value) {
      return
    }
    actionError.value = null
    const previousDraft = draft.value

    if (activeChatId.value === null) {
      try {
        await createChatInternal()
      } catch (cause) {
        actionError.value = describeError(cause, 'ai.errors.createChat')
        return
      }
    }
    const chatId = activeChatId.value
    if (chatId === null) {
      return
    }

    draft.value = ''
    sending.value = true
    assistantDelivered.value = false
    streamingText.value = ''
    streamingReasoning.value = ''
    streamingSteps.value = []
    const controller = new AbortController()
    abortController = controller
    let userMessageReceived = false

    try {
      await flushActiveDocumentDraft()
      await sendAiMessage(
        api,
        slug.value,
        chatId,
        { content: text, currentDocumentId: activeDocumentId.value },
        async (event) => {
          if (event.type === 'user_message') {
            userMessageReceived = true
          }
          if (controller.signal.aborted) {
            return
          }
          await handleStreamEvent(event)
        },
        controller.signal
      )
    } catch (cause) {
      if (!controller.signal.aborted) {
        actionError.value = describeError(cause, 'ai.errors.send')
        if (!userMessageReceived) {
          draft.value = previousDraft
        }
      }
    } finally {
      if (abortController === controller) {
        abortController = null
      }
      if (!controller.signal.aborted) {
        sending.value = false
      }
      assistantDelivered.value = false
      streamingText.value = ''
      streamingReasoning.value = ''
      streamingSteps.value = []
    }
    if (controller.signal.aborted) {
      sending.value = false
    }
  }

  function stop(): void {
    const controller = abortController
    if (!controller) {
      return
    }
    controller.abort()
    abortController = null
    sending.value = false
    assistantDelivered.value = false
    streamingText.value = ''
    streamingReasoning.value = ''
    streamingSteps.value = []
  }

  function onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && open.value && !deleteOpen.value) {
      closePanel()
    }
  }

  watch(slug, () => {
    resetState()
    if (open.value) {
      void loadChats()
      void loadModels()
    }
  })

  onMounted(() => {
    window.addEventListener('keydown', onKeydown)
  })

  onBeforeUnmount(() => {
    window.removeEventListener('keydown', onKeydown)
    abortController?.abort()
    abortController = null
  })

  return {
    t,
    canUse,
    open,
    showChatList,
    chats,
    chatsLoading,
    chatsError,
    models,
    modelsLoading,
    modelsError,
    updatingModel,
    settingsOpen,
    imageAction,
    textModels,
    imageModels,
    selectedModelId,
    selectedImageModelId,
    selectedModel,
    selectedImageModel,
    activeChatId,
    activeChat,
    messages,
    messagesLoading,
    messagesError,
    sending,
    assistantDelivered,
    draft,
    streamingText,
    streamingReasoning,
    streamingSteps,
    actionError,
    activeDocumentLabel,
    canSend,
    deleteOpen,
    deleteTarget,
    deleteError,
    deleteSubmitting,
    loadChats,
    loadModels,
    openPanel,
    closePanel,
    togglePanel,
    openChatList,
    selectChat,
    createChat,
    toggleSettings,
    changeTextModel,
    changeImageModel,
    approveImage,
    rejectImage,
    openDeleteChat,
    confirmDeleteChat,
    toolStepLabel,
    toolStepError,
    toolStepDocumentPath,
    send,
    stop
  }
}
