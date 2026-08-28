export {
  DOCUMENT_TYPE_INFO,
  getDocumentTypeLabel,
  isDocumentVerified,
  isDocumentUsable,
  getStatusLabel,
  getStatusColor,
} from './documentTypes';

export type {
  DocumentType,
  DocumentStatus,
  DocumentRecord,
  DocumentExtraction,
  ExtractedField,
  DocumentRequirement,
  DocumentTypeInfo,
} from './documentTypes';

export { documentStore } from './documentStore';
export { documentProcessor, ProcessingResult } from './documentProcessor';
