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
  | 'TIMELINE'

export type DocumentSelectableType = Exclude<DocumentType, 'SECTION'>

export type DocumentSystemKey = 'PROJECT_DESCRIPTION' | 'ENVIRONMENT' | 'PLOT'

export interface DocumentSummary {
  id: number
  projectId: number
  parentId: number | null
  position: number
  type: DocumentType
  systemKey: DocumentSystemKey | null
  icon: string | null
  title: string
  startDate: string | null
  endDate: string | null
  createdAt: string
  updatedAt: string
}

export interface DocumentDetail extends DocumentSummary {
  content: string
}

export interface DocumentImageInfo {
  id: number
  url: string
  mimeType: string
  size: number
  createdAt: string
}

export interface CreateDocumentInput {
  title: string
  parentId: number
  type?: DocumentSelectableType
  icon?: string | null
  startDate?: string
  endDate?: string
}

export interface UpdateDocumentInput {
  title?: string
  content?: string
  type?: DocumentSelectableType
  icon?: string | null
  startDate?: string
  endDate?: string
}

export interface MoveDocumentInput {
  parentId: number
  position: number
}

export interface DocumentTreeNode {
  document: DocumentSummary
  children: DocumentTreeNode[]
}
