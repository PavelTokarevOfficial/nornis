export type DocumentSystemKey =
  | 'PROJECT_DESCRIPTION'
  | 'ENVIRONMENT'
  | 'PLOT';

export interface DocumentSystemSectionDefinition {
  key: DocumentSystemKey;
  title: string;
  position: number;
}

export const DOCUMENT_SYSTEM_SECTIONS: readonly DocumentSystemSectionDefinition[] =
  [
    { key: 'PROJECT_DESCRIPTION', title: 'Описание проекта', position: 0 },
    { key: 'ENVIRONMENT', title: 'Окружение', position: 1 },
    { key: 'PLOT', title: 'Сюжет', position: 2 },
  ];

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
  position: number;
  type: DocumentType;
  systemKey: DocumentSystemKey | null;
  icon: string | null;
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
