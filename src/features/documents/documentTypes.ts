/**
 * Document System Types — Phase 4
 * 
 * Document states:
 * - required: Document is needed but not yet uploaded
 * - missing: Document was required but user has none
 * - uploaded: File has been uploaded but not processed
 * - processing: Document AI is analyzing the document
 * - extracted: OCR/AI has extracted information
 * - needs_review: Extracted but confidence is low
 * - verified: Document has been verified (NOT automatic)
 * - rejected: Document was rejected during verification
 * - expired: Document's validity period has passed
 * 
 * IMPORTANT:
 * - uploaded ≠ verified
 * - extracted ≠ verified
 * - Only verification process can mark a document verified
 */

export type DocumentType =
  | 'aadhaar'
  | 'income_certificate'
  | 'education_certificate'
  | 'caste_certificate'
  | 'domicile'
  | 'bank_passbook'
  | 'marksheet'
  | 'school_bonafide'
  | 'land_record'
  | 'other';

export type DocumentStatus =
  | 'required'
  | 'missing'
  | 'uploaded'
  | 'processing'
  | 'extracted'
  | 'needs_review'
  | 'verified'
  | 'rejected'
  | 'expired';

export interface DocumentTypeInfo {
  type: DocumentType;
  label: string;
  description: string;
  acceptedFormats: string[];
  validityPeriod?: string;
  isSensitive: boolean;
}

export interface DocumentRecord {
  id: string;
  userId: string;
  type: DocumentType;
  label: string;
  status: DocumentStatus;
  fileUri?: string;
  fileName?: string;
  fileSize?: number;
  mimeType?: string;
  uploadedAt?: string;
  processedAt?: string;
  verifiedAt?: string;
  expiresAt?: string;
}

export interface DocumentExtraction {
  documentId: string;
  documentType: DocumentType | 'unknown';
  typeConfidence: number;
  fields: ExtractedField[];
  extractor: 'mock' | 'gemini' | 'ocr';
  extractedAt: string;
  warnings: string[];
  lowConfidenceFields?: string[];
}

export interface ExtractedField {
  name: string;
  label: string;
  value: string;
  confidence: number;
  isSensitive?: boolean;
  requiresReview?: boolean;
  sourceRegion?: { x: number; y: number; width: number; height: number };
}

export interface DocumentRequirement {
  type: DocumentType;
  label: string;
  mandatory: boolean;
  description?: string;
  acceptedFormats?: string[];
  validityPeriod?: string;
}

export const DOCUMENT_TYPE_INFO: Record<DocumentType, DocumentTypeInfo> = {
  aadhaar: {
    type: 'aadhaar',
    label: 'Aadhaar Card',
    description: 'Unique Identification Authority of India (UIDAI) issued Aadhaar',
    acceptedFormats: ['pdf', 'jpg', 'jpeg', 'png'],
    isSensitive: true,
  },
  income_certificate: {
    type: 'income_certificate',
    label: 'Income Certificate',
    description: 'Certificate from local authority showing annual family income',
    acceptedFormats: ['pdf', 'jpg', 'jpeg', 'png'],
    validityPeriod: '1 year',
    isSensitive: true,
  },
  education_certificate: {
    type: 'education_certificate',
    label: 'Education Certificate',
    description: 'School/college leaving certificate or bonafide certificate',
    acceptedFormats: ['pdf', 'jpg', 'jpeg', 'png'],
    isSensitive: false,
  },
  caste_certificate: {
    type: 'caste_certificate',
    label: 'Caste Certificate',
    description: 'Certificate from competent authority for reserved categories',
    acceptedFormats: ['pdf', 'jpg', 'jpeg', 'png'],
    isSensitive: true,
  },
  domicile: {
    type: 'domicile',
    label: 'Domicile Certificate',
    description: 'Proof of residence in a particular state',
    acceptedFormats: ['pdf', 'jpg', 'jpeg', 'png'],
    validityPeriod: 'permanent',
    isSensitive: false,
  },
  bank_passbook: {
    type: 'bank_passbook',
    label: 'Bank Passbook / Account Statement',
    description: 'First page of bank passbook or recent account statement',
    acceptedFormats: ['pdf', 'jpg', 'jpeg', 'png'],
    isSensitive: true,
  },
  marksheet: {
    type: 'marksheet',
    label: 'Marksheet',
    description: 'Latest marksheet from school or college',
    acceptedFormats: ['pdf', 'jpg', 'jpeg', 'png'],
    isSensitive: false,
  },
  school_bonafide: {
    type: 'school_bonafide',
    label: 'School Bonafide Certificate',
    description: 'Certificate from school confirming student enrollment',
    acceptedFormats: ['pdf', 'jpg', 'jpeg', 'png'],
    isSensitive: false,
  },
  land_record: {
    type: 'land_record',
    label: 'Land Record (7-12 Extract)',
    description: 'Agricultural land ownership document from revenue records',
    acceptedFormats: ['pdf', 'jpg', 'jpeg', 'png'],
    isSensitive: false,
  },
  other: {
    type: 'other',
    label: 'Other Document',
    description: 'Any other supporting document',
    acceptedFormats: ['pdf', 'jpg', 'jpeg', 'png'],
    isSensitive: false,
  },
};

export function getDocumentTypeLabel(type: DocumentType): string {
  return DOCUMENT_TYPE_INFO[type]?.label ?? type;
}

export function isDocumentVerified(record: DocumentRecord): boolean {
  return record.status === 'verified';
}

export function isDocumentUsable(record: DocumentRecord): boolean {
  return record.status === 'verified' || record.status === 'extracted' || record.status === 'needs_review';
}

export function getStatusLabel(status: DocumentStatus): string {
  const labels: Record<DocumentStatus, string> = {
    required: 'Required',
    missing: 'Missing',
    uploaded: 'Uploaded',
    processing: 'Processing...',
    extracted: 'Extracted',
    needs_review: 'Needs Review',
    verified: 'Verified',
    rejected: 'Rejected',
    expired: 'Expired',
  };
  return labels[status];
}

export function getStatusColor(status: DocumentStatus): string {
  const colors: Record<DocumentStatus, string> = {
    required: '#6B7280',
    missing: '#EF4444',
    uploaded: '#F59E0B',
    processing: '#3B82F6',
    extracted: '#F59E0B',
    needs_review: '#F59E0B',
    verified: '#22C55E',
    rejected: '#EF4444',
    expired: '#EF4444',
  };
  return colors[status];
}
