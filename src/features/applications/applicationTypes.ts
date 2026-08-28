/**
 * Application System Types — Phase 4
 * 
 * Application Draft statuses:
 * - draft: Application is being prepared
 * - incomplete: Missing required fields or documents
 * - ready_for_review: All requirements met, ready to review before submission
 * - submitted: Actually submitted (not implemented in Phase 4)
 */

export type ApplicationStatus = 'draft' | 'incomplete' | 'ready_for_review' | 'submitted';

export interface ApplicationField {
  fieldId: string;
  label: string;
  value: string | undefined;
  source: 'user_context' | 'document_extraction' | 'conversation' | 'manual' | 'unknown';
  confidence: number;
  required: boolean;
  editable: boolean;
}

export interface ApplicationDocumentRequirement {
  documentType: string;
  label: string;
  status: 'verified' | 'present' | 'missing' | 'unverified';
  documentId?: string;
}

export interface ApplicationDraft {
  id: string;
  schemeId: string;
  schemeName: string;
  userId: string;
  status: ApplicationStatus;
  fields: ApplicationField[];
  missingFields: string[];
  requiredDocuments: ApplicationDocumentRequirement[];
  createdAt: string;
  updatedAt: string;
  warnings: string[];
}

export function getStatusLabel(status: ApplicationStatus): string {
  const labels: Record<ApplicationStatus, string> = {
    draft: 'Draft',
    incomplete: 'Incomplete',
    ready_for_review: 'Ready for Review',
    submitted: 'Submitted',
  };
  return labels[status];
}

export function getStatusColor(status: ApplicationStatus): string {
  const colors: Record<ApplicationStatus, string> = {
    draft: '#6B7280',
    incomplete: '#F59E0B',
    ready_for_review: '#22C55E',
    submitted: '#3B82F6',
  };
  return colors[status];
}

export function calculateApplicationProgress(draft: ApplicationDraft): {
  filledFields: number;
  totalFields: number;
  percentage: number;
  missingCount: number;
  verifiedDocs: number;
  totalDocs: number;
} {
  const filledFields = draft.fields.filter(f => f.value !== undefined && f.value !== '').length;
  const totalFields = draft.fields.length;
  const missingCount = draft.missingFields.length;
  const verifiedDocs = draft.requiredDocuments.filter(d => d.status === 'verified').length;
  const totalDocs = draft.requiredDocuments.length;

  return {
    filledFields,
    totalFields,
    percentage: totalFields > 0 ? Math.round((filledFields / totalFields) * 100) : 0,
    missingCount,
    verifiedDocs,
    totalDocs,
  };
}
