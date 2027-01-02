import { computed, ref, watch, type InjectionKey } from 'vue'
import {
  buildDocumentTree,
  collectDocumentSubtreeIds,
  findDocumentAncestorIds,
  getDocumentDisplayTitle,
  isDatedDocumentType,
  isSystemDocument,
  useDocumentTreeStore,
  type CreateDocumentInput,
  type DocumentPropertiesValues,
  type DocumentSummary,
  type MoveDocumentInput
} from '~~/entities/document'
import type { ProjectDetail } from '~~/entities/project'
import { ApiError, useApi } from '~~/shared/api'

export type DocumentDropPlacement = 'before' | 'after' | 'inside'

export interface DocumentTreeDragController {
  canDrag: (document: DocumentSummary) => boolean
  isDragging: (documentId: number) => boolean
  indicatorFor: (documentId: number) => DocumentDropPlacement | null
  onDragStart: (event: DragEvent, document: DocumentSummary) => void
  onDragOver: (event: DragEvent, target: DocumentSummary) => void
  onDrop: (event: DragEvent, target: DocumentSummary) => void
  onDragEnd: () => void
}

export const documentTreeDragKey: InjectionKey<DocumentTreeDragController> =
  Symbol('document-tree-drag')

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
    if (typeof raw !== 'string' || !/^-?\d+$/.test(raw)) {
      return null
    }
    const parsed = Number(raw)
    return Number.isInteger(parsed) && parsed !== 0 ? parsed : null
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

  const draggedId = ref<number | null>(null)
  const dropTarget = ref<{ documentId: number; placement: DocumentDropPlacement } | null>(null)
  const moveError = ref<string | null>(null)
  const moveSubmitting = ref(false)
  let draggedSubtreeIds: Set<number> | null = null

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
      if (cause.code === 'document_move_invalid') {
        return t('documents.errors.moveInvalid')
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
    if (!parent) {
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
      const parent = store.findSummary(parentId)
      if (!parent) {
        return
      }
      const input: CreateDocumentInput = {
        title: values.title,
        type: values.type,
        ...(isSystemDocument(parent) && parent.systemKey !== null
          ? { sectionKey: parent.systemKey }
          : { parentId: parent.id })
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

  function compareSiblingPositions(left: DocumentSummary, right: DocumentSummary): number {
    return left.position - right.position || left.id - right.id
  }

  function childrenOf(target: DocumentSummary, excludeId: number): DocumentSummary[] {
    if (isSystemDocument(target)) {
      if (target.systemKey === null) {
        return []
      }
      return store.documents
        .filter(
          (document) =>
            document.parentId === null &&
            document.sectionKey === target.systemKey &&
            document.id !== excludeId
        )
        .sort(compareSiblingPositions)
    }
    return store.documents
      .filter((document) => document.parentId === target.id && document.id !== excludeId)
      .sort(compareSiblingPositions)
  }

  function siblingDocuments(target: DocumentSummary, excludeId: number): DocumentSummary[] {
    if (isSystemDocument(target)) {
      return []
    }
    if (target.parentId !== null) {
      return store.documents
        .filter((document) => document.parentId === target.parentId && document.id !== excludeId)
        .sort(compareSiblingPositions)
    }
    if (target.sectionKey !== null) {
      return store.documents
        .filter(
          (document) =>
            document.parentId === null &&
            document.sectionKey === target.sectionKey &&
            document.id !== excludeId
        )
        .sort(compareSiblingPositions)
    }
    return []
  }

  function siblingTargetPayload(
    target: DocumentSummary
  ): Pick<MoveDocumentInput, 'parentId' | 'sectionKey'> | null {
    if (target.parentId !== null) {
      return { parentId: target.parentId }
    }
    if (target.sectionKey !== null) {
      return { sectionKey: target.sectionKey }
    }
    return null
  }

  function isInsidePlotSubtree(documentId: number | null): boolean {
    if (documentId === null) {
      return false
    }
    const byId = new Map(store.documents.map((document) => [document.id, document]))
    let current = byId.get(documentId)
    const seen = new Set<number>()
    while (current && !seen.has(current.id)) {
      if (current.systemKey === 'PLOT' || current.sectionKey === 'PLOT') {
        return true
      }
      seen.add(current.id)
      if (current.parentId !== null) {
        current = byId.get(current.parentId)
        continue
      }
      return false
    }
    return false
  }

  function plotGroupAncestorId(target: DocumentSummary): number | null {
    if (target.parentId !== null) {
      return target.parentId
    }
    if (target.sectionKey !== null) {
      const section = store.documents.find(
        (document) => document.type === 'SECTION' && document.systemKey === target.sectionKey
      )
      return section?.id ?? null
    }
    return null
  }

  function canDropInside(
    dragged: DocumentSummary,
    target: DocumentSummary,
    subtreeIds: Set<number>
  ): boolean {
    return target.id !== dragged.id && !subtreeIds.has(target.id)
  }

  function canDropAsSibling(
    dragged: DocumentSummary,
    target: DocumentSummary,
    subtreeIds: Set<number>
  ): boolean {
    if (
      isSystemDocument(target) ||
      target.id === dragged.id ||
      subtreeIds.has(target.id) ||
      (target.parentId === null && target.sectionKey === null)
    ) {
      return false
    }
    if (
      isInsidePlotSubtree(plotGroupAncestorId(target)) &&
      (isDatedDocumentType(dragged.type) || isDatedDocumentType(target.type))
    ) {
      return false
    }
    return true
  }

  function resolveDropPlacement(
    event: DragEvent,
    target: DocumentSummary
  ): DocumentDropPlacement | null {
    if (draggedId.value === null || moveSubmitting.value) {
      return null
    }
    const dragged = store.findSummary(draggedId.value)
    const subtreeIds = draggedSubtreeIds
    if (!dragged || !subtreeIds) {
      return null
    }
    const inside = canDropInside(dragged, target, subtreeIds)
    const sibling = canDropAsSibling(dragged, target, subtreeIds)
    if (!inside && !sibling) {
      return null
    }
    const row = event.currentTarget
    let ratio = 0.5
    if (row instanceof HTMLElement) {
      const rect = row.getBoundingClientRect()
      if (rect.height > 0) {
        ratio = Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height))
      }
    }
    if (inside && sibling) {
      if (ratio < 0.3) {
        return 'before'
      }
      if (ratio > 0.7) {
        return 'after'
      }
      return 'inside'
    }
    if (inside) {
      return 'inside'
    }
    return ratio < 0.5 ? 'before' : 'after'
  }

  function resolveMove(
    dragged: DocumentSummary,
    target: DocumentSummary,
    placement: DocumentDropPlacement
  ): MoveDocumentInput | null {
    if (placement === 'inside') {
      if (isSystemDocument(target)) {
        if (target.systemKey === null) {
          return null
        }
        return {
          sectionKey: target.systemKey,
          position: childrenOf(target, dragged.id).length
        }
      }
      return {
        parentId: target.id,
        position: childrenOf(target, dragged.id).length
      }
    }
    const payload = siblingTargetPayload(target)
    if (!payload) {
      return null
    }
    const siblings = siblingDocuments(target, dragged.id)
    const targetIndex = siblings.findIndex((document) => document.id === target.id)
    if (targetIndex === -1) {
      return null
    }
    return {
      ...payload,
      position: placement === 'before' ? targetIndex : targetIndex + 1
    }
  }

  async function submitMove(document: DocumentSummary, input: MoveDocumentInput): Promise<void> {
    moveError.value = null
    moveSubmitting.value = true
    try {
      await store.move(api, slug.value, document.id, input)
    } catch (cause) {
      moveError.value = describeError(cause, 'documents.errors.move')
    } finally {
      moveSubmitting.value = false
    }
  }

  function clearDragState(): void {
    draggedId.value = null
    dropTarget.value = null
    draggedSubtreeIds = null
  }

  const drag: DocumentTreeDragController = {
    canDrag(document) {
      return canEdit.value && !isSystemDocument(document) && !moveSubmitting.value
    },
    isDragging(documentId) {
      return draggedId.value === documentId
    },
    indicatorFor(documentId) {
      return dropTarget.value?.documentId === documentId ? dropTarget.value.placement : null
    },
    onDragStart(event, document) {
      if (!canEdit.value || isSystemDocument(document) || moveSubmitting.value) {
        event.preventDefault()
        return
      }
      draggedId.value = document.id
      dropTarget.value = null
      moveError.value = null
      draggedSubtreeIds = new Set(collectDocumentSubtreeIds(store.documents, document.id))
      if (event.dataTransfer) {
        event.dataTransfer.effectAllowed = 'move'
        event.dataTransfer.setData('text/plain', String(document.id))
      }
    },
    onDragOver(event, target) {
      const placement = resolveDropPlacement(event, target)
      if (!placement) {
        dropTarget.value = null
        return
      }
      event.preventDefault()
      if (event.dataTransfer) {
        event.dataTransfer.dropEffect = 'move'
      }
      if (dropTarget.value?.documentId !== target.id || dropTarget.value.placement !== placement) {
        dropTarget.value = { documentId: target.id, placement }
      }
    },
    onDrop(event, target) {
      if (draggedId.value === null) {
        return
      }
      const placement = resolveDropPlacement(event, target)
      const dragged = store.findSummary(draggedId.value)
      clearDragState()
      if (!placement || !dragged) {
        return
      }
      event.preventDefault()
      const input = resolveMove(dragged, target, placement)
      if (!input) {
        return
      }
      void submitMove(dragged, input)
    },
    onDragEnd() {
      clearDragState()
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
    submitDelete,
    drag,
    moveError
  }
}
