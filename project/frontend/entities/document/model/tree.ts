import { isDatedDocumentType } from './hierarchy'
import type { DocumentSummary, DocumentTreeNode } from './types'

function compareDocuments(left: DocumentSummary, right: DocumentSummary): number {
  return left.position - right.position || left.id - right.id
}

function compareDatedDocuments(left: DocumentSummary, right: DocumentSummary): number {
  const leftDate = left.startDate ?? '\uffff'
  const rightDate = right.startDate ?? '\uffff'
  if (leftDate !== rightDate) {
    return leftDate < rightDate ? -1 : 1
  }
  return left.id - right.id
}

function comparePlotSiblings(left: DocumentSummary, right: DocumentSummary): number {
  const leftDated = isDatedDocumentType(left.type)
  const rightDated = isDatedDocumentType(right.type)
  if (leftDated && rightDated) {
    return compareDatedDocuments(left, right)
  }
  if (leftDated !== rightDated) {
    return leftDated ? -1 : 1
  }
  return compareDocuments(left, right)
}

export function buildDocumentTree(documents: DocumentSummary[]): DocumentTreeNode[] {
  const ids = new Set(documents.map((document) => document.id))
  const childrenByParent = new Map<number | null, DocumentSummary[]>()
  const roots: DocumentSummary[] = []

  for (const document of documents) {
    const parentId =
      document.parentId !== null && ids.has(document.parentId) ? document.parentId : null
    if (parentId === null) {
      roots.push(document)
      continue
    }
    const siblings = childrenByParent.get(parentId) ?? []
    siblings.push(document)
    childrenByParent.set(parentId, siblings)
  }

  const plotSubtreeIds = new Set<number>()
  const queue = documents
    .filter((document) => document.systemKey === 'PLOT')
    .map((document) => document.id)
  while (queue.length > 0) {
    const current = queue.shift()
    if (current === undefined || plotSubtreeIds.has(current)) {
      continue
    }
    plotSubtreeIds.add(current)
    for (const child of childrenByParent.get(current) ?? []) {
      queue.push(child.id)
    }
  }

  const visited = new Set<number>()

  function buildNodes(items: DocumentSummary[], parentId: number | null): DocumentTreeNode[] {
    const comparator =
      parentId !== null && plotSubtreeIds.has(parentId)
        ? comparePlotSiblings
        : compareDocuments
    return [...items].sort(comparator).flatMap((document) => {
      if (visited.has(document.id)) {
        return []
      }
      visited.add(document.id)
      const children = buildNodes(childrenByParent.get(document.id) ?? [], document.id)
      return [{ document, children }]
    })
  }

  return buildNodes(roots, null)
}

export function getPlotChronologicalDocuments(documents: DocumentSummary[]): DocumentSummary[] {
  const childrenByParent = new Map<number, number[]>()
  for (const document of documents) {
    if (document.parentId === null) {
      continue
    }
    const siblings = childrenByParent.get(document.parentId) ?? []
    siblings.push(document.id)
    childrenByParent.set(document.parentId, siblings)
  }

  const plotIds = new Set<number>()
  const queue = documents
    .filter((document) => document.systemKey === 'PLOT')
    .map((document) => document.id)
  while (queue.length > 0) {
    const current = queue.shift()
    if (current === undefined || plotIds.has(current)) {
      continue
    }
    plotIds.add(current)
    queue.push(...(childrenByParent.get(current) ?? []))
  }

  return documents
    .filter((document) => plotIds.has(document.id) && isDatedDocumentType(document.type))
    .sort(compareDatedDocuments)
}

export function collectDocumentSubtreeIds(documents: DocumentSummary[], rootId: number): number[] {
  const childrenByParent = new Map<number, number[]>()
  for (const document of documents) {
    if (document.parentId === null) {
      continue
    }
    const siblings = childrenByParent.get(document.parentId) ?? []
    siblings.push(document.id)
    childrenByParent.set(document.parentId, siblings)
  }

  const result: number[] = []
  const queue = [rootId]
  while (queue.length > 0) {
    const current = queue.shift()
    if (current === undefined || result.includes(current)) {
      continue
    }
    result.push(current)
    queue.push(...(childrenByParent.get(current) ?? []))
  }
  return result
}

export function findDocumentAncestorIds(
  documents: DocumentSummary[],
  documentId: number
): number[] {
  const byId = new Map(documents.map((document) => [document.id, document]))
  const ancestors: number[] = []
  let current = byId.get(documentId)
  const seen = new Set<number>()
  while (current && current.parentId !== null && !seen.has(current.id)) {
    seen.add(current.id)
    ancestors.push(current.parentId)
    current = byId.get(current.parentId)
  }
  return ancestors
}
