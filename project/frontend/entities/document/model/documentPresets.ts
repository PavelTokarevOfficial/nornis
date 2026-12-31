import type { DocumentSummary, DocumentType } from './types'
import type { Translate } from './schema'

export interface DocumentTypePreset {
  type: DocumentType
  defaultIcon: string
}

export const DOCUMENT_TYPE_PRESETS: readonly DocumentTypePreset[] = [
  { type: 'NOTE', defaultIcon: '📝' },
  { type: 'CHARACTER', defaultIcon: '🧑' },
  { type: 'LOCATION', defaultIcon: '🗺️' },
  { type: 'PLANET', defaultIcon: '🪐' },
  { type: 'RACE', defaultIcon: '🛸' },
  { type: 'FACTION', defaultIcon: '⚔️' },
  { type: 'ITEM', defaultIcon: '🗡️' },
  { type: 'EVENT', defaultIcon: '⚡' },
  { type: 'STORY', defaultIcon: '📖' },
  { type: 'TIMELINE', defaultIcon: '🕰️' }
]

export const DOCUMENT_SELECTABLE_TYPES: readonly DocumentType[] = DOCUMENT_TYPE_PRESETS.map(
  (preset) => preset.type
)

const SYSTEM_SECTION_PRESET: DocumentTypePreset = { type: 'SECTION', defaultIcon: '📁' }

const PRESETS_BY_TYPE = new Map<DocumentType, DocumentTypePreset>([
  ...DOCUMENT_TYPE_PRESETS.map((preset) => [preset.type, preset] as const),
  [SYSTEM_SECTION_PRESET.type, SYSTEM_SECTION_PRESET]
])

export function getDocumentTypePreset(type: DocumentType): DocumentTypePreset {
  return PRESETS_BY_TYPE.get(type) ?? { type: 'NOTE', defaultIcon: '📝' }
}

export function getDocumentIcon(document: Pick<DocumentSummary, 'type' | 'icon'>): string {
  if (document.icon && document.icon.trim().length > 0) {
    return document.icon
  }
  return getDocumentTypePreset(document.type).defaultIcon
}

export function isSystemDocument(
  document: Pick<DocumentSummary, 'systemKey'>
): boolean {
  return document.systemKey !== null
}

export function getDocumentDisplayTitle(
  document: Pick<DocumentSummary, 'title' | 'systemKey'>,
  t: Translate
): string {
  return document.systemKey ? t(`documents.systemSections.${document.systemKey}`) : document.title
}
