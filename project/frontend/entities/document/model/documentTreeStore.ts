import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { ApiClient } from '~~/shared/api'
import {
  createDocument,
  deleteDocument,
  listDocuments,
  moveDocument,
  updateDocument
} from '../api/document.api'
import { collectDocumentSubtreeIds } from './tree'
import type {
  CreateDocumentInput,
  DocumentDetail,
  DocumentSummary,
  MoveDocumentInput,
  UpdateDocumentInput
} from './types'

function toSummary(document: DocumentSummary): DocumentSummary {
  return {
    id: document.id,
    projectId: document.projectId,
    parentId: document.parentId,
    sectionKey: document.sectionKey,
    position: document.position,
    type: document.type,
    systemKey: document.systemKey,
    title: document.title,
    startDate: document.startDate,
    endDate: document.endDate,
    createdAt: document.createdAt,
    updatedAt: document.updatedAt
  }
}

export const useDocumentTreeStore = defineStore('document-tree', () => {
  const slug = ref<string | null>(null)
  const documents = ref<DocumentSummary[]>([])
  const loading = ref(false)
  const loaded = ref(false)
  const documentReload = ref<{ documentId: number; revision: number } | null>(null)
  let reloadRevision = 0
  let generation = 0
  let pendingLoad: Promise<void> | null = null
  let pendingSlug: string | null = null

  function ensureProject(projectSlug: string): void {
    if (slug.value === projectSlug) {
      return
    }
    slug.value = projectSlug
    documents.value = []
    loaded.value = false
    loading.value = false
    pendingLoad = null
    pendingSlug = null
    generation += 1
  }

  async function load(
    api: ApiClient,
    projectSlug: string,
    options: { force?: boolean } = {}
  ): Promise<void> {
    ensureProject(projectSlug)
    if (loaded.value && !options.force) {
      return
    }
    if (pendingLoad && pendingSlug === projectSlug) {
      return pendingLoad
    }

    const token = ++generation
    loading.value = true
    const request = (async () => {
      try {
        const list = await listDocuments(api, projectSlug)
        if (token === generation && slug.value === projectSlug) {
          documents.value = list.map(toSummary)
          loaded.value = true
        }
      } finally {
        if (token === generation) {
          loading.value = false
          if (pendingSlug === projectSlug) {
            pendingLoad = null
            pendingSlug = null
          }
        }
      }
    })()
    pendingLoad = request
    pendingSlug = projectSlug
    return request
  }

  function upsert(document: DocumentSummary): void {
    const summary = toSummary(document)
    const index = documents.value.findIndex((entry) => entry.id === summary.id)
    if (index === -1) {
      documents.value = [...documents.value, summary]
      return
    }
    const next = [...documents.value]
    next[index] = summary
    documents.value = next
  }

  function removeSubtree(documentId: number): void {
    const removedIds = new Set(collectDocumentSubtreeIds(documents.value, documentId))
    documents.value = documents.value.filter((entry) => !removedIds.has(entry.id))
  }

  async function create(
    api: ApiClient,
    projectSlug: string,
    input: CreateDocumentInput
  ): Promise<DocumentDetail> {
    ensureProject(projectSlug)
    const created = await createDocument(api, projectSlug, input)
    upsert(created)
    return created
  }

  async function update(
    api: ApiClient,
    projectSlug: string,
    documentId: number,
    input: UpdateDocumentInput
  ): Promise<DocumentDetail> {
    ensureProject(projectSlug)
    const updated = await updateDocument(api, projectSlug, documentId, input)
    upsert(updated)
    return updated
  }

  async function move(
    api: ApiClient,
    projectSlug: string,
    documentId: number,
    input: MoveDocumentInput
  ): Promise<DocumentSummary[]> {
    ensureProject(projectSlug)
    const updated = await moveDocument(api, projectSlug, documentId, input)
    if (slug.value === projectSlug) {
      documents.value = updated.map(toSummary)
      loaded.value = true
    }
    return updated
  }

  async function remove(api: ApiClient, projectSlug: string, documentId: number): Promise<void> {
    ensureProject(projectSlug)
    await deleteDocument(api, projectSlug, documentId)
    removeSubtree(documentId)
  }

  function findSummary(documentId: number): DocumentSummary | null {
    return documents.value.find((entry) => entry.id === documentId) ?? null
  }

  function requestDocumentReload(documentId: number): void {
    reloadRevision += 1
    documentReload.value = { documentId, revision: reloadRevision }
  }

  return {
    slug,
    documents,
    loading,
    loaded,
    load,
    upsert,
    removeSubtree,
    create,
    update,
    move,
    remove,
    findSummary,
    documentReload,
    requestDocumentReload
  }
})
