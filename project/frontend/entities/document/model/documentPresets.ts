import {
  BookOpen,
  Dna,
  Folder,
  History,
  MapPin,
  Orbit,
  Package,
  StickyNote,
  Swords,
  UserRound,
  Zap
} from '@lucide/vue'
import type { Component } from 'vue'
import type { DocumentSummary, DocumentType } from './types'
import type { Translate } from './schema'

export interface DocumentTypePreset {
  type: DocumentType
  icon: Component
}

export const DOCUMENT_TYPE_PRESETS: readonly DocumentTypePreset[] = [
  { type: 'NOTE', icon: StickyNote },
  { type: 'CHARACTER', icon: UserRound },
  { type: 'LOCATION', icon: MapPin },
  { type: 'PLANET', icon: Orbit },
  { type: 'RACE', icon: Dna },
  { type: 'FACTION', icon: Swords },
  { type: 'ITEM', icon: Package },
  { type: 'EVENT', icon: Zap },
  { type: 'STORY', icon: BookOpen },
  { type: 'TIMELINE', icon: History }
] satisfies readonly DocumentTypePreset[]

export const DOCUMENT_SELECTABLE_TYPES: readonly DocumentType[] = DOCUMENT_TYPE_PRESETS.map(
  (preset) => preset.type
)

const SYSTEM_SECTION_PRESET: DocumentTypePreset = { type: 'SECTION', icon: Folder }

const PRESETS_BY_TYPE = new Map<DocumentType, DocumentTypePreset>([
  ...DOCUMENT_TYPE_PRESETS.map((preset) => [preset.type, preset] as const),
  [SYSTEM_SECTION_PRESET.type, SYSTEM_SECTION_PRESET]
])

export function getDocumentTypePreset(type: DocumentType): DocumentTypePreset {
  return PRESETS_BY_TYPE.get(type) ?? { type: 'NOTE', icon: StickyNote }
}

export function getDocumentIcon(document: Pick<DocumentSummary, 'type'>): Component {
  return getDocumentTypePreset(document.type).icon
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
