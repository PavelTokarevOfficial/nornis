import { DOCUMENT_SELECTABLE_TYPES } from './documentPresets'
import type {
  DocumentSelectableType,
  DocumentSummary,
  DocumentType
} from './types'

export const DOCUMENT_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

export type DatedDocumentType = 'STORY' | 'EVENT'

export function isDatedDocumentType(
  type: DocumentType | null | undefined
): type is DatedDocumentType {
  return type === 'STORY' || type === 'EVENT'
}

export function isValidDateOnly(value: string): boolean {
  if (!DOCUMENT_DATE_PATTERN.test(value)) {
    return false
  }
  const [year, month, day] = value.split('-').map(Number)
  if (
    year === undefined ||
    month === undefined ||
    day === undefined ||
    year < 1 ||
    month < 1 ||
    month > 12
  ) {
    return false
  }
  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  const daysInMonth = [
    31,
    leapYear ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31
  ]
  const maxDay = daysInMonth[month - 1]
  return maxDay !== undefined && day >= 1 && day <= maxDay
}

export function allowedChildTypes(
  parent: Pick<DocumentSummary, 'type' | 'systemKey'>
): DocumentSelectableType[] {
  if (parent.systemKey === 'PROJECT_DESCRIPTION') {
    return ['NOTE']
  }
  if (parent.systemKey === 'ENVIRONMENT') {
    return ['TIMELINE', 'NOTE']
  }
  if (parent.systemKey === 'PLOT') {
    return ['STORY', 'EVENT', 'NOTE']
  }

  switch (parent.type) {
    case 'NOTE':
    case 'SECTION':
      return []
    case 'STORY':
      return ['EVENT', 'NOTE']
    case 'EVENT':
      return ['NOTE']
    case 'TIMELINE':
      return ['PLANET', 'LOCATION', 'RACE', 'FACTION', 'CHARACTER', 'ITEM', 'NOTE']
    case 'PLANET':
    case 'LOCATION':
    case 'RACE':
    case 'FACTION':
      return ['CHARACTER', 'ITEM', 'NOTE']
    case 'CHARACTER':
    case 'ITEM':
      return ['NOTE']
  }
}

export function isDocumentTypeAllowedAsChild(
  parent: Pick<DocumentSummary, 'type' | 'systemKey'>,
  type: DocumentType
): boolean {
  return allowedChildTypes(parent).some((allowed) => allowed === type)
}

export function allowedTargetTypes(
  document: Pick<DocumentSummary, 'id' | 'parentId' | 'type' | 'systemKey'>,
  documents: DocumentSummary[]
): DocumentSelectableType[] {
  const parent =
    document.parentId === null
      ? null
      : (documents.find((entry) => entry.id === document.parentId) ?? null)
  const candidates: readonly DocumentSelectableType[] =
    parent === null
      ? (DOCUMENT_SELECTABLE_TYPES as DocumentSelectableType[])
      : allowedChildTypes(parent)
  const children = documents.filter((entry) => entry.parentId === document.id)

  return candidates.filter((candidate) =>
    children.every((child) => isDocumentTypeAllowedAsChild({ type: candidate, systemKey: null }, child.type))
  )
}
