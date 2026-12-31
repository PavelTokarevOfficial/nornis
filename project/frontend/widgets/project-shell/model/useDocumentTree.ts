import { computed, ref, watch } from 'vue'
import {
  allowedChildTypes,
  buildDocumentTree,
  collectDocumentSubtreeIds,
  findDocumentAncestorIds,
  getDocumentDisplayTitle,
  isDatedDocumentType,
  isSystemDocument,
  useDocumentTreeStore,
  type CreateDocumentInput,
  type DocumentPropertiesValues,
  type DocumentSummary
} from '~~/entities/document'
import type { ProjectDetail } from '~~/entities/project'
import { ApiError, useApi } from '~~/shared/api'

export function useDocumentTree(project: () => ProjectDetail) {
  const { t } = useI18n()
  const api = useApi()
  const route = useRoute()
  const localePath = useLocalePath()
  const store = useDocumentTreeStore()

  const slug = computed(() => project().slug)
  const canEdit = computed(() => project().isOwner || project().myPermission === 'EDIT')
  const tree = computed(() => buildDocumentTree(store.documents))
  const loadError = ref<string | null>(null)
  const expandedIds = ref<Set<number>>(new Set())

  const activeId = computed<number | null>(() => {
    const raw = route.params.documentId
    if (typeof raw !== 'string') {
      return null
    }
    const parsed = Number(raw)
    return Number.isInteger(parsed) && parsed > 0 ? parsed : null
  })

  const createOpen = ref(false)
  const createParentId = ref<number | null>(null)
  const createParentTitle = computed(() => {
    if (createParentId.value === null) {
      return null
    }
    const parent = store.findSummary(createParentId.value)
    return parent ? getDocumentDisplayTitle(parent, t) : null
  })
  const createAllowedTypes = computed(() => {
    if (createParentId.value === null) {
      return []
    }
    const parent = store.findSummary(createParentId.value)
    return parent ? allowedChildTypes(parent) : []
  })
  const createError = ref<string | null>(null)
  const createSubmitting = ref(false)

  const renameOpen = ref(false)
  const renameTarget = ref<DocumentSummary | null>(null)
  const renameError = ref<string | null>(null)
  const renameSubmitting = ref(false)

  const deleteOpen = ref(false)
  const deleteTarget = ref<DocumentSummary | null>(null)
  const deleteError = ref<string | null>(null)
  const deleteSubmitting = ref(false)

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

  async function loadDocuments(force = false): Promise<void> {
    loadError.value = null
    try {
      await store.load(api, slug.value, { force })
    } catch (cause) {
      loadError.value =
        cause instanceof ApiError && cause.code === 'network_error'
          ? t('documents.errors.network')
          : t('documents.errors.load')
    }
  }

  function toggleExpanded(documentId: number): void {
    const next = new Set(expandedIds.value)
    if (next.has(documentId)) {
      next.delete(documentId)
    } else {
      next.add(documentId)
    }
    expandedIds.value = next
  }

  function expand(documentId: number): void {
    if (expandedIds.value.has(documentId)) {
      return
    }
    const next = new Set(expandedIds.value)
    next.add(documentId)
    expandedIds.value = next
  }

  function openCreate(parentId: number): void {
    const parent = store.findSummary(parentId)
    if (!parent || allowedChildTypes(parent).length === 0) {
      return
    }
    createParentId.value = parentId
    createError.value = null
    createOpen.value = true
  }

  async function submitCreate(values: DocumentPropertiesValues): Promise<void> {
    const parentId = createParentId.value
    if (parentId === null) {
      return
    }
    createError.value = null
    createSubmitting.value = true
    try {
      const input: CreateDocumentInput = {
        title: values.title,
        type: values.type,
        icon: values.icon.length > 0 ? values.icon : null,
        parentId
      }
      if (isDatedDocumentType(values.type)) {
        input.startDate = values.startDate ?? ''
        input.endDate = values.endDate ?? ''
      }
      const created = await store.create(api, slug.value, input)
      expand(parentId)
      createOpen.value = false
      await navigateTo(localePath(`/app/project/${slug.value}/docs/${created.id}`))
    } catch (cause) {
      createError.value = describeError(cause, 'documents.errors.generic')
    } finally {
      createSubmitting.value = false
    }
  }

  function openRename(document: DocumentSummary): void {
    if (isSystemDocument(document)) {
      return
    }
    renameTarget.value = document
    renameError.value = null
    renameOpen.value = true
  }

  async function submitRename(title: string): Promise<void> {
    if (!renameTarget.value) {
      return
    }
    renameError.value = null
    renameSubmitting.value = true
    try {
      await store.update(api, slug.value, renameTarget.value.id, { title })
      renameOpen.value = false
    } catch (cause) {
      renameError.value = describeError(cause, 'documents.errors.generic')
    } finally {
      renameSubmitting.value = false
    }
  }

  function openDelete(document: DocumentSummary): void {
    if (isSystemDocument(document)) {
      return
    }
    deleteTarget.value = document
    deleteError.value = null
    deleteOpen.value = true
  }

  async function submitDelete(): Promise<void> {
    if (!deleteTarget.value) {
      return
    }
    deleteError.value = null
    deleteSubmitting.value = true
    try {
      const removedIds = collectDocumentSubtreeIds(store.documents, deleteTarget.value.id)
      await store.remove(api, slug.value, deleteTarget.value.id)
      deleteOpen.value = false
      if (activeId.value !== null && removedIds.includes(activeId.value)) {
        await navigateTo(localePath(`/app/project/${slug.value}`))
      }
    } catch (cause) {
      deleteError.value = describeError(cause, 'documents.errors.generic')
    } finally {
      deleteSubmitting.value = false
    }
  }

  watch(
    slug,
    () => {
      expandedIds.value = new Set()
      void loadDocuments()
    },
    { immediate: true }
  )

  watch(
    [activeId, () => store.documents],
    ([documentId, documents]) => {
      if (documentId === null) {
        return
      }
      const ancestors = findDocumentAncestorIds(documents, documentId)
      if (ancestors.length === 0) {
        return
      }
      const next = new Set(expandedIds.value)
      let changed = false
      for (const ancestorId of ancestors) {
        if (!next.has(ancestorId)) {
          next.add(ancestorId)
          changed = true
        }
      }
      if (changed) {
        expandedIds.value = next
      }
    },
    { immediate: true }
  )

  return {
    t,
    slug,
    canEdit,
    tree,
    loading: computed(() => store.loading),
    loadError,
    expandedIds,
    activeId,
    loadDocuments,
    toggleExpanded,
    createOpen,
    createParentId,
    createParentTitle,
    createAllowedTypes,
    createError,
    createSubmitting,
    openCreate,
    submitCreate,
    renameOpen,
    renameTarget,
    renameError,
    renameSubmitting,
    openRename,
    submitRename,
    deleteOpen,
    deleteTarget,
    deleteError,
    deleteSubmitting,
    openDelete,
    submitDelete
  }
}
