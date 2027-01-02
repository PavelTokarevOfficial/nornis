export {
  createDocument,
  deleteDocument,
  fetchDocumentImage,
  getDocument,
  listDocuments,
  moveDocument,
  updateDocument,
  uploadDocumentImage
} from './api/document.api'
export type {
  CreateDocumentInput,
  DocumentDetail,
  DocumentImageInfo,
  DocumentSelectableType,
  DocumentSummary,
  DocumentSystemKey,
  DocumentTreeNode,
  DocumentType,
  MoveDocumentInput,
  UpdateDocumentInput
} from './model/types'
export {
  DOCUMENT_SELECTABLE_TYPES,
  DOCUMENT_TYPE_PRESETS,
  getDocumentDisplayTitle,
  getDocumentIcon,
  getDocumentTypePreset,
  isSystemDocument,
  type DocumentTypePreset
} from './model/documentPresets'
export {
  buildDocumentTree,
  collectDocumentSubtreeIds,
  findDocumentAncestorIds,
  getPlotChronologicalDocuments
} from './model/tree'
export {
  DOCUMENT_DATE_PATTERN,
  allowedChildTypes,
  allowedTargetTypes,
  isDatedDocumentType,
  isDocumentTypeAllowedAsChild,
  isValidDateOnly,
  type DatedDocumentType
} from './model/hierarchy'
export {
  DOCUMENT_IMAGE_ACCEPT,
  DOCUMENT_IMAGE_MIME_TYPES,
  MAX_DOCUMENT_IMAGE_BYTES,
  documentImageApiPath,
  isDocumentImageUrl,
  validateDocumentImageFile,
  type DocumentImageValidationError
} from './model/image'
export {
  documentPropertiesSchema,
  documentTitleSchema,
  type DocumentPropertiesValues,
  type Translate
} from './model/schema'
export { createDocumentImageProxy, type DocumentImageProxy } from './model/imageProxy'
export { useDocumentTreeStore } from './model/documentTreeStore'
export {
  flushActiveDocumentDraft,
  registerDocumentDraftFlushHandler
} from './model/documentDraftRegistry'
export { default as DocumentPropertiesDialog } from './ui/DocumentPropertiesDialog.vue'
