/**
 * DocumentStore — manages user's uploaded documents
 * 
 * PRIVACY NOTES:
 * - Document files are stored locally
 * - Document contents are never logged
 * - Only metadata is tracked in memory
 * - Sensitive fields are marked with isSensitive
 */

import type {
  DocumentRecord,
  DocumentStatus,
  DocumentType,
  DocumentExtraction,
} from './documentTypes';

// In-memory store for document metadata
type DocumentListener = (documents: DocumentRecord[]) => void;

class DocumentStore {
  private _documents: DocumentRecord[] = [];
  private _extractions: Map<string, DocumentExtraction> = new Map();
  private _listeners: DocumentListener[] = [];

  /**
   * Get all documents
   */
  getDocuments(): DocumentRecord[] {
    return [...this._documents];
  }

  /**
   * Get documents by type
   */
  getDocumentsByType(type: DocumentType): DocumentRecord[] {
    return this._documents.filter(d => d.type === type);
  }

  /**
   * Get a single document by ID
   */
  getDocument(id: string): DocumentRecord | undefined {
    return this._documents.find(d => d.id === id);
  }

  /**
   * Get extraction for a document
   */
  getExtraction(documentId: string): DocumentExtraction | undefined {
    return this._extractions.get(documentId);
  }

  /**
   * Add a new document record
   */
  addDocument(doc: Omit<DocumentRecord, 'id' | 'uploadedAt'>): string {
    const id = `doc_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const record: DocumentRecord = {
      ...doc,
      id,
      uploadedAt: new Date().toISOString(),
    };
    this._documents.push(record);
    this._notify();
    return id;
  }

  /**
   * Update document status
   */
  updateDocumentStatus(id: string, status: DocumentStatus, updates?: Partial<DocumentRecord>): boolean {
    const index = this._documents.findIndex(d => d.id === id);
    if (index === -1) return false;
    
    this._documents[index] = {
      ...this._documents[index],
      ...updates,
      status,
    };
    this._notify();
    return true;
  }

  /**
   * Set extraction results for a document
   */
  setExtraction(documentId: string, extraction: DocumentExtraction): void {
    this._extractions.set(documentId, extraction);
    // Also update the document status based on extraction confidence
    const doc = this._documents.find(d => d.id === documentId);
    if (doc) {
      const newStatus: DocumentStatus = extraction.typeConfidence < 0.8
        ? 'needs_review'
        : 'extracted';
      this.updateDocumentStatus(documentId, newStatus);
    }
  }

  /**
   * Mark document as verified (after verification process)
   */
  verifyDocument(id: string): boolean {
    const doc = this._documents.find(d => d.id === id);
    if (!doc) return false;
    
    return this.updateDocumentStatus(id, 'verified', {
      verifiedAt: new Date().toISOString(),
    });
  }

  /**
   * Mark document as rejected
   */
  rejectDocument(id: string): boolean {
    return this.updateDocumentStatus(id, 'rejected');
  }

  /**
   * Remove a document
   */
  removeDocument(id: string): boolean {
    const index = this._documents.findIndex(d => d.id === id);
    if (index === -1) return false;
    
    this._documents.splice(index, 1);
    this._extractions.delete(id);
    this._notify();
    return true;
  }

  /**
   * Get documents that need attention
   */
  getDocumentsNeedingAttention(): DocumentRecord[] {
    return this._documents.filter(d =>
      d.status === 'missing' ||
      d.status === 'rejected' ||
      d.status === 'expired' ||
      d.status === 'needs_review'
    );
  }

  /**
   * Get documents in processing state
   */
  getProcessingDocuments(): DocumentRecord[] {
    return this._documents.filter(d => d.status === 'processing');
  }

  /**
   * Get verified documents
   */
  getVerifiedDocuments(): DocumentRecord[] {
    return this._documents.filter(d => d.status === 'verified');
  }

  /**
   * Subscribe to document changes
   */
  subscribe(listener: DocumentListener): () => void {
    this._listeners.push(listener);
    listener(this._documents);
    return () => {
      this._listeners = this._listeners.filter(l => l !== listener);
    };
  }

  /**
   * Clear all documents (for testing/reset)
   */
  clear(): void {
    this._documents = [];
    this._extractions.clear();
    this._notify();
  }

  private _notify(): void {
    this._listeners.forEach(l => l([...this._documents]));
  }
}

/** Singleton instance */
export const documentStore = new DocumentStore();
