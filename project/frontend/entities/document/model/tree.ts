import { isDatedDocumentType } from './hierarchy'
import type { DocumentSummary, DocumentSystemKey, DocumentTreeNode } from './types'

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

function virtualSectionsByKey(
  documents: DocumentSummary[]
): Map<DocumentSystemKey, DocumentSummary> {
  const result = new Map<DocumentSystemKey, DocumentSummary>()
  for (const document of documents) {
    if (document.type === 'SECTION' && document.systemKey !== null) {
      result.set(document.systemKey, document)
    }
  }
  return result
}

function resolveParentId(
  document: DocumentSummary,
  ids: Set<number>,
  sections: Map<DocumentSystemKey, DocumentSummary>
): number | null {
  if (document.parentId !== null) {
    return ids.has(document.parentId) ? document.parentId : null
  }
  if (document.sectionKey !== null) {
    return sections.get(document.sectionKey)?.id ?? null
  }
  return null
}

function groupChildrenByParent(
  documents: DocumentSummary[]
): Map<number, DocumentSummary[]> {
  const ids = new Set(documents.map((document) => document.id))
  const sections = virtualSectionsByKey(documents)
  const childrenByParent = new Map<number, DocumentSummary[]>()
  for (const document of documents) {
    const parentId = resolveParentId(document, ids, sections)
    if (parentId === null) {
      continue
    }
    const siblings = childrenByParent.get(parentId) ?? []
    siblings.push(document)
    childrenByParent.set(parentId, siblings)
  }
  return childrenByParent
}

export function buildDocumentTree(documents: DocumentSummary[]): DocumentTreeNode[] {
  const ids = new Set(documents.map((document) => document.id))
  const sections = virtualSectionsByKey(documents)
  const childrenByParent = new Map<number, DocumentSummary[]>()
  const roots: DocumentSummary[] = []

  for (const document of documents) {
    const parentId = resolveParentId(document, ids, sections)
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
  const childrenByParent = groupChildrenByParent(documents)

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
    for (const child of childrenByParent.get(current) ?? []) {
      queue.push(child.id)
    }
  }

  return documents
    .filter((document) => plotIds.has(document.id) && isDatedDocumentType(document.type))
    .sort(compareDatedDocuments)
}

export function collectDocumentSubtreeIds(documents: DocumentSummary[], rootId: number): number[] {
  const childrenByParent = groupChildrenByParent(documents)
  const childIds = new Map<number, number[]>()
  for (const [parentId, children] of childrenByParent) {
    childIds.set(
      parentId,
      children.map((child) => child.id)
    )
  }

  const result: number[] = []
  const queue = [rootId]
  while (queue.length > 0) {
    const current = queue.shift()
    if (current === undefined || result.includes(current)) {
      continue
    }
    result.push(current)
    queue.push(...(childIds.get(current) ?? []))
  }
  return result
}

export function findDocumentAncestorIds(
  documents: DocumentSummary[],
  documentId: number
): number[] {
  const byId = new Map(documents.map((document) => [document.id, document]))
  const sections = virtualSectionsByKey(documents)
  const ancestors: number[] = []
  const seen = new Set<number>()
  let current = byId.get(documentId)

  if (!current) {
    return ancestors
  }
  if (current.parentId === null) {
    if (current.sectionKey !== null) {
      const section = sections.get(current.sectionKey)
      if (section) {
        ancestors.push(section.id)
      }
    }
    return ancestors
  }

  while (current && current.parentId !== null && !seen.has(current.id)) {
    seen.add(current.id)
    const ancestorsParent = byId.get(current.parentId)
    if (!ancestorsParent) {
      break
    }
    ancestors.push(ancestorsParent.id)
    if (ancestorsParent.parentId === null) {
      if (ancestorsParent.sectionKey !== null) {
        const section = sections.get(ancestorsParent.sectionKey)
        if (section) {
          ancestors.push(section.id)
        }
      }
      break
    }
    current = ancestorsParent
  }
  return ancestors
}
