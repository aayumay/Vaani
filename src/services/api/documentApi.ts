/**
 * Document API — Phase 14 Mobile ↔ Backend Integration
 * 
 * Connects mobile document flow to backend:
 * - POST /api/v1/documents/upload - Upload and process
 * - GET /api/v1/documents/:id/status - Get processing status
 * - GET /api/v1/documents/:id/extraction - Get extraction result
 * - POST /api/v1/documents/:id/confirm - Confirm extracted fields
 * - POST /api/v1/documents/:id/reject - Reject document
 * - GET /api/v1/documents/types - Get supported document types
 */

import { apiClient, type ApiResponse } from './apiClient';
import type { DocumentRecord } from '../../features/documents';

// ─── Document Types ─────────────────────────────────────────────────────────

export interface DocumentUploadRequest {
  filename: string;
  mimeType: string;
  base64Content: string;
  documentType?: string;
}

export interface DocumentUploadResponse {
  success: boolean;
  documentId: string;
  status: 'processing' | 'needs_review';
  documentType?: string;
  message: string;
  fields?: ExtractedField[];
  conflicts?: ConflictInfo[];
  nextStep?: string;
}

export interface ExtractedField {
  field: string;
  label: string;
  value: string;
  confidence: number;
  isSensitive: boolean;
  requiresReview: boolean;
}

export interface ConflictInfo {
  fieldId: string;
  type: string;
  existingValue?: string;
  extractedValue: string;
}

export interface DocumentStatusResponse {
  documentId: string;
  status: string;
  documentType?: string;
  filename?: string;
  uploadedAt?: string;
  processedAt?: string;
  message: string;
}

export interface DocumentConfirmRequest {
  confirmedFields: Array<{
    field: string;
    value: unknown;
    confidence?: number;
  }>;
  resolveConflicts?: Array<{
    field: string;
    resolution: 'keep_existing' | 'use_document' | 'manual';
    manualValue?: unknown;
  }>;
}

export interface DocumentConfirmResponse {
  success: boolean;
  documentId: string;
  confirmedFieldsCount: number;
  message: string;
  userContext: {
    updatedFieldsCount: number;
    note: string;
  };
  eligibilityChanges?: EligibilityChange;
  nextSteps: string[];
}

export interface EligibilityChange {
  previousEligibility: Record<string, unknown>;
  newEligibility: Record<string, unknown>;
  newlySatisfied: string[];
  newlyUnsatisfied: string[];
  newlyEligible: string[];
  newlyIneligible: string[];
  recommendedNextAction?: string;
}

export interface DocumentTypeInfo {
  type: string;
  label: string;
  category: string;
  description: string;
}

// ─── Document API ─────────────────────────────────────────────────────────

class DocumentApi {
  /**
   * Upload and process a document
   * Flow: Upload → Store → Classify → Extract → Return for review
   */
  async upload(request: DocumentUploadRequest): Promise<ApiResponse<DocumentUploadResponse>> {
    return apiClient.post<DocumentUploadResponse>('/api/v1/documents/upload', {
      body: request,
    });
  }

  /**
   * Get document processing status
   */
  async getStatus(documentId: string): Promise<ApiResponse<DocumentStatusResponse>> {
    return apiClient.get<DocumentStatusResponse>(`/api/v1/documents/${documentId}/status`);
  }

  /**
   * Get extraction result after processing
   */
  async getExtraction(documentId: string): Promise<ApiResponse<DocumentUploadResponse>> {
    return apiClient.get<DocumentUploadResponse>(`/api/v1/documents/${documentId}/extraction`);
  }

  /**
   * Confirm extracted fields after user review
   * Flow: Confirm → Update User Context → Re-evaluate Eligibility
   */
  async confirm(
    documentId: string,
    request: DocumentConfirmRequest
  ): Promise<ApiResponse<DocumentConfirmResponse>> {
    return apiClient.post<DocumentConfirmResponse>(
      `/api/v1/documents/${documentId}/confirm`,
      { body: request }
    );
  }

  /**
   * Reject document and allow re-upload
   */
  async reject(
    documentId: string,
    reason?: string
  ): Promise<ApiResponse<{ success: boolean; documentId: string; message: string }>> {
    return apiClient.post<{ success: boolean; documentId: string; message: string }>(
      `/api/v1/documents/${documentId}/reject`,
      { body: { reason } }
    );
  }

  /**
   * Delete a document
   */
  async delete(
    documentId: string
  ): Promise<ApiResponse<{ success: boolean; documentId: string; message: string }>> {
    return apiClient.delete<{ success: boolean; documentId: string; message: string }>(
      `/api/v1/documents/${documentId}`
    );
  }

  /**
   * List user's documents
   */
  async list(): Promise<ApiResponse<{ success: boolean; documents: DocumentRecord[]; count: number }>> {
    return apiClient.get<{ success: boolean; documents: DocumentRecord[]; count: number }>(
      '/api/v1/documents'
    );
  }

  /**
   * Get supported document types
   */
  async getTypes(): Promise<ApiResponse<{ documentTypes: DocumentTypeInfo[] }>> {
    return apiClient.get<{ documentTypes: DocumentTypeInfo[] }>('/api/v1/documents/types');
  }

  /**
   * Check if backend is available
   */
  async healthCheck(): Promise<boolean> {
    const response = await apiClient.get<{ status: string }>('/api/v1/health');
    return response.success;
  }
}

// ─── Singleton ─────────────────────────────────────────────────────────

export const documentApi = new DocumentApi();

export default documentApi;
