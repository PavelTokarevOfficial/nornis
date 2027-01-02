export type DocumentSystemKey =
  | 'PROJECT_DESCRIPTION'
  | 'ENVIRONMENT'
  | 'PLOT';

export const DOCUMENT_SYSTEM_KEYS: readonly DocumentSystemKey[] = [
  'PROJECT_DESCRIPTION',
  'ENVIRONMENT',
  'PLOT',
];

export interface DocumentSystemSectionDefinition {
  key: DocumentSystemKey;
  title: string;
  position: number;
  virtualId: number;
}

export const DOCUMENT_SYSTEM_SECTIONS: readonly DocumentSystemSectionDefinition[] =
  [
    {
      key: 'PROJECT_DESCRIPTION',
      title: 'Описание проекта',
      position: 0,
      virtualId: -1,
    },
    {
      key: 'ENVIRONMENT',
      title: 'Окружение',
      position: 1,
      virtualId: -2,
    },
    {
      key: 'PLOT',
      title: 'Сюжет',
      position: 2,
      virtualId: -3,
    },
  ];

export function getDocumentSystemSectionByKey(
  key: DocumentSystemKey,
): DocumentSystemSectionDefinition {
  const section = DOCUMENT_SYSTEM_SECTIONS.find((entry) => entry.key === key);
  if (!section) {
    throw new Error(`Unknown document system section: ${key}`);
  }
  return section;
}

export function getDocumentSystemSectionByVirtualId(
  id: number,
): DocumentSystemSectionDefinition | null {
  return DOCUMENT_SYSTEM_SECTIONS.find((entry) => entry.virtualId === id) ?? null;
}

export type DocumentType =
  | 'NOTE'
  | 'SECTION'
  | 'CHARACTER'
  | 'LOCATION'
  | 'PLANET'
  | 'RACE'
  | 'FACTION'
  | 'ITEM'
  | 'EVENT'
  | 'STORY'
  | 'TIMELINE';

export const DOCUMENT_TYPES: readonly DocumentType[] = [
  'NOTE',
  'SECTION',
  'CHARACTER',
  'LOCATION',
  'PLANET',
  'RACE',
  'FACTION',
  'ITEM',
  'EVENT',
  'STORY',
  'TIMELINE',
];

export interface DocumentSummary {
  id: number;
  projectId: number;
  parentId: number | null;
  sectionKey: DocumentSystemKey | null;
  position: number;
  type: DocumentType;
  systemKey: DocumentSystemKey | null;
  title: string;
  startDate: string | null;
  endDate: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface DocumentDetail extends DocumentSummary {
  content: string;
}

export interface DocumentImageInfo {
  id: number;
  url: string;
  mimeType: string;
  size: number;
  createdAt: Date;
}
