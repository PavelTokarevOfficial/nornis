import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  allowedTargetTypes,
  createDocumentImageProxy,
  registerDocumentDraftFlushHandler,
  getDocument,
  getDocumentDisplayTitle,
  getPlotChronologicalDocuments,
  isDatedDocumentType,
  isSystemDocument,
  updateDocument,
  uploadDocumentImage,
  useDocumentTreeStore,
  validateDocumentImageFile,
  type DocumentDetail,
  type DocumentPropertiesValues,
  type DocumentSummary,
  type UpdateDocumentInput
} from '~~/entities/document'
import { useAppTheme } from '~~/features/theme-switcher'
import { ApiError, useApi } from '~~/shared/api'
import { useProjectPage } from '~~/widgets/project-shell'

const AUTOSAVE_DELAY_MS = 1000

export type DocumentSaveStatus = 'idle' | 'saving' | 'saved' | 'error'

function parseDocumentId(value: unknown): number | null {
  if (typeof value !== 'string' || value.trim().length === 0) {
    return null
  }
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null
}

export function useDocumentPage() {
  const { t } = useI18n()
  const route = useRoute()
  const localePath = useLocalePath()
  const api = useApi()
  const store = useDocumentTreeStore()
  const { isDark } = useAppTheme()

  const page = useProjectPage()
  const { session, slug, project, loadProject } = page

  const documentId = computed(() => parseDocumentId(route.params.documentId))
  const document = ref<DocumentDetail | null>(null)
  const loading = ref(false)
  const notFound = ref(false)
  const error = ref<string | null>(null)
  const draftContent = ref('')
  const savedContent = ref('')
  const saveStatus = ref<DocumentSaveStatus>('idle')
  const uploadError = ref<string | null>(null)

  const displayTitle = computed(() =>
    document.value ? getDocumentDisplayTitle(document.value, t) : null
  )

  const allowedPropertiesTypes = computed(() =>
    document.value ? allowedTargetTypes(document.value, store.documents) : []
  )

  const plotChronologicalDocuments = computed(() => getPlotChronologicalDocuments(store.documents))
  const plotIndex = computed(() => {
    const current = document.value
    if (!current) {
      return -1
    }
    return plotChronologicalDocuments.value.findIndex((entry) => entry.id === current.id)
  })
  const showPlotNavigation = computed(() =>
    document.value ? isDatedDocumentType(document.value.type) : false
  )
  const previousDocument = computed<DocumentSummary | null>(() =>
    plotIndex.value > 0 ? (plotChronologicalDocuments.value[plotIndex.value - 1] ?? null) : null
  )
  const nextDocument = computed<DocumentSummary | null>(() => {
    const index = plotIndex.value
    if (index < 0 || index >= plotChronologicalDocuments.value.length - 1) {
      return null
    }
    return plotChronologicalDocuments.value[index + 1] ?? null
  })

  useSeoMeta({
    title: () => displayTitle.value ?? t('meta.documentTitle')
  })

  const propertiesOpen = ref(false)
  const propertiesError = ref<string | null>(null)
  const propertiesSubmitting = ref(false)

  const canEdit = computed(() =>
    Boolean(project.value && (project.value.isOwner || project.value.myPermission === 'EDIT'))
  )
  const theme = computed<'light' | 'dark'>(() => (isDark.value ? 'dark' : 'light'))
  const imageProxy = createDocumentImageProxy(api)

  let documentGeneration = 0
  let saveTimer: ReturnType<typeof setTimeout> | null = null
  let savingPromise: Promise<void> | null = null

  function clearSaveTimer(): void {
    if (saveTimer) {
      clearTimeout(saveTimer)
      saveTimer = null
    }
  }

  function describeError(cause: unknown, fallbackKey: string): string {
    if (cause instanceof ApiError) {
      if (cause.code === 'network_error') {
        return t('documents.errors.network')
      }
      if (cause.code === 'edit_forbidden') {
        return t('documents.errors.editForbidden')
      }
      if (cause.code === 'document_system_protected') {
        return t('documents.errors.systemProtected')
      }
      if (cause.code === 'document_type_not_allowed') {
        return t('documents.errors.typeNotAllowed')
      }
      if (cause.code === 'document_dates_invalid') {
        return t('documents.errors.datesInvalid')
      }
    }
    return t(fallbackKey)
  }

  function describeImageError(cause: unknown): string {
    if (cause instanceof ApiError) {
      if (cause.code === 'network_error') {
        return t('documents.image.errors.network')
      }
      if (cause.code === 'invalid_document_image_type') {
        return t('documents.image.errors.invalid_type')
      }
      if (cause.code === 'document_image_too_large' || cause.code === 'payload_too_large') {
        return t('documents.image.errors.too_large')
      }
      if (cause.code === 'edit_forbidden') {
        return t('documents.errors.editForbidden')
      }
    }
    return t('documents.image.errors.generic')
  }

  async function loadDocument(): Promise<void> {
    documentGeneration += 1
    const generation = documentGeneration
    clearSaveTimer()
    savingPromise = null
    document.value = null
    draftContent.value = ''
    savedContent.value = ''
    saveStatus.value = 'idle'
    uploadError.value = null
    error.value = null
    notFound.value = false
    propertiesOpen.value = false
    propertiesError.value = null

    if (!session.value) {
      loading.value = false
      return
    }
    const id = documentId.value
    if (id === null) {
      loading.value = false
      notFound.value = true
      return
    }

    loading.value = true
    try {
      const loaded = await getDocument(api, slug.value, id)
      if (generation !== documentGeneration) {
        return
      }
      document.value = loaded
      draftContent.value = loaded.content
      savedContent.value = loaded.content
      saveStatus.value = 'saved'
      store.upsert(loaded)
    } catch (cause) {
      if (generation !== documentGeneration) {
        return
      }
      if (
        cause instanceof ApiError &&
        (cause.code === 'document_not_found' || cause.code === 'project_not_found')
      ) {
        notFound.value = true
      } else if (cause instanceof ApiError && cause.code === 'network_error') {
        error.value = t('documents.errors.network')
      } else {
        error.value = t('documents.errors.loadDocument')
      }
    } finally {
      if (generation === documentGeneration) {
        loading.value = false
      }
    }
  }

  async function flushCurrent(): Promise<void> {
    clearSaveTimer()
    if (savingPromise) {
      await savingPromise
    }
    const target = document.value
    if (!target || !canEdit.value || draftContent.value === savedContent.value) {
      return
    }
    const content = draftContent.value
    try {
      const updated = await updateDocument(api, slug.value, target.id, { content })
      store.upsert(updated)
      savedContent.value = content
      if (draftContent.value === savedContent.value) {
        saveStatus.value = 'saved'
      }
    } catch (cause) {
      console.error('Failed to save document changes', cause)
    }
  }

  async function runSaveLoop(flushAll: boolean): Promise<void> {
    const generation = documentGeneration
    clearSaveTimer()
    while (generation === documentGeneration) {
      if (!canEdit.value) {
        return
      }
      const target = document.value
      if (!target) {
        return
      }
      if (draftContent.value === savedContent.value) {
        saveStatus.value = 'saved'
        return
      }
      if (savingPromise) {
        await savingPromise
        if (generation !== documentGeneration || !flushAll) {
          return
        }
        continue
      }

      const content = draftContent.value
      saveStatus.value = 'saving'
      let succeeded = true
      const request = (async () => {
        try {
          const updated = await updateDocument(api, slug.value, target.id, { content })
          if (generation !== documentGeneration) {
            return
          }
          store.upsert(updated)
          savedContent.value = content
          if (draftContent.value === savedContent.value) {
            saveStatus.value = 'saved'
          }
        } catch {
          succeeded = false
          if (generation === documentGeneration) {
            saveStatus.value = 'error'
          }
        } finally {
          if (generation === documentGeneration) {
            savingPromise = null
          }
        }
      })()
      savingPromise = request
      await request
      if (generation !== documentGeneration || !flushAll || !succeeded) {
        return
      }
    }
  }

  function scheduleSave(): void {
    clearSaveTimer()
    saveTimer = setTimeout(() => {
      saveTimer = null
      void runSaveLoop(false)
    }, AUTOSAVE_DELAY_MS)
  }

  function onContentChange(markdown: string): void {
    if (!canEdit.value || !document.value) {
      return
    }
    draftContent.value = markdown
    if (markdown === savedContent.value) {
      clearSaveTimer()
      saveStatus.value = 'saved'
      return
    }
    saveStatus.value = 'saving'
    scheduleSave()
  }

  function saveNow(): void {
    if (!canEdit.value || !document.value) {
      return
    }
    void runSaveLoop(true)
  }

  function onKeydown(event: KeyboardEvent): void {
    if (
      !(event.metaKey || event.ctrlKey) ||
      event.altKey ||
      event.key.toLowerCase() !== 's' ||
      !canEdit.value ||
      !document.value
    ) {
      return
    }
    event.preventDefault()
    saveNow()
  }

  async function uploadImage(file: File): Promise<string> {
    const target = document.value
    if (!target || !canEdit.value) {
      const message = t('documents.errors.editForbidden')
      uploadError.value = message
      throw new Error(message)
    }
    uploadError.value = null
    const validation = validateDocumentImageFile(file)
    if (validation) {
      const message = t(`documents.image.errors.${validation}`)
      uploadError.value = message
      throw new Error(message)
    }
    try {
      const uploaded = await uploadDocumentImage(api, slug.value, target.id, file)
      return uploaded.url
    } catch (cause) {
      const message = describeImageError(cause)
      if (document.value?.id === target.id) {
        uploadError.value = message
      }
      throw new Error(message, { cause })
    }
  }

  function resolveImageUrl(url: string): string | Promise<string> {
    return imageProxy.resolve(url)
  }

  function openProperties(): void {
    if (!document.value || isSystemDocument(document.value)) {
      return
    }
    propertiesError.value = null
    propertiesOpen.value = true
  }

  async function submitProperties(values: DocumentPropertiesValues): Promise<void> {
    const target = document.value
    if (!target || isSystemDocument(target)) {
      return
    }
    propertiesError.value = null
    propertiesSubmitting.value = true
    try {
      const input: UpdateDocumentInput = {
        title: values.title,
        type: values.type,
        icon: values.icon.length > 0 ? values.icon : null
      }
      if (isDatedDocumentType(values.type)) {
        input.startDate = values.startDate ?? ''
        input.endDate = values.endDate ?? ''
      }
      const updated = await store.update(api, slug.value, target.id, input)
      if (document.value?.id === updated.id) {
        document.value = {
          ...document.value,
          title: updated.title,
          type: updated.type,
          icon: updated.icon,
          startDate: updated.startDate,
          endDate: updated.endDate,
          updatedAt: updated.updatedAt
        }
      }
      propertiesOpen.value = false
    } catch (cause) {
      propertiesError.value = describeError(cause, 'documents.errors.generic')
    } finally {
      propertiesSubmitting.value = false
    }
  }

  let navigationToken = 0

  watch(
    [session, slug, documentId],
    async () => {
      const token = ++navigationToken
      if (document.value) {
        await flushCurrent()
      }
      if (token !== navigationToken) {
        return
      }
      await loadDocument()
    },
    { immediate: true }
  )

  watch(
    () => store.documentReload,
    (request) => {
      if (request && document.value && request.documentId === document.value.id) {
        void loadDocument()
      }
    }
  )

  let unregisterFlushHandler: (() => void) | null = null

  onMounted(() => {
    window.addEventListener('keydown', onKeydown)
    unregisterFlushHandler = registerDocumentDraftFlushHandler(flushCurrent)
  })

  onBeforeUnmount(() => {
    window.removeEventListener('keydown', onKeydown)
    unregisterFlushHandler?.()
    unregisterFlushHandler = null
    imageProxy.dispose()
    void flushCurrent().finally(() => {
      documentGeneration += 1
      savingPromise = null
    })
  })

  return {
    t,
    localePath,
    session,
    slug,
    project,
    projectLoading: page.loading,
    projectNotFound: page.notFound,
    projectError: page.error,
    loadProject,
    documentId,
    document,
    displayTitle,
    allowedPropertiesTypes,
    showPlotNavigation,
    previousDocument,
    nextDocument,
    loading,
    notFound,
    error,
    canEdit,
    theme,
    saveStatus,
    uploadError,
    propertiesOpen,
    propertiesError,
    propertiesSubmitting,
    loadDocument,
    onContentChange,
    saveNow,
    uploadImage,
    resolveImageUrl,
    openProperties,
    submitProperties
  }
}
