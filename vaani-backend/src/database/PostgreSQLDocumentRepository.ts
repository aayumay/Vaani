/**
 * PostgreSQL Document Repository - Phase 13
 * 
 * Persists user documents with extraction results and confirmation status.
 */

import { getPool, isDatabaseConnected } from './index';
import { v4 as uuidv4 } from 'uuid';

export interface DocumentRecord {
  id: string;
  userId: string;
  documentType: string;
  originalFilename: string;
  storedFilename: string;
  storagePath: string;
  mimeType: string;
  fileSize: number;
  checksum: string;
  status: 'uploaded' | 'processing' | 'extracted' | 'needs_review' | 'verified' | 'rejected' | 'expired';
  extractionResult?: any;
  confirmedFields?: any[];
  verifiedAt?: string;
  verifiedBy?: string;
  uploadedAt: string;
  processedAt?: string;
  confirmedAt?: string;
  metadata?: any;
}

export interface IDocumentRepository {
  initialize(): Promise<void>;
  createDocument(doc: Omit<DocumentRecord, 'id' | 'uploadedAt'>): Promise<string>;
  getDocument(id: string): Promise<DocumentRecord | null>;
  getDocumentsByUser(userId: string): Promise<DocumentRecord[]>;
  getDocumentsByType(userId: string, documentType: string): Promise<DocumentRecord[]>;
  getDocumentsByStatus(userId: string, status: string): Promise<DocumentRecord[]>;
  updateStatus(id: string, status: string): Promise<void>;
  setExtractionResult(id: string, result: any): Promise<void>;
  confirmDocument(id: string, confirmedFields: any[]): Promise<void>;
  rejectDocument(id: string, reason?: string): Promise<void>;
  deleteDocument(id: string): Promise<void>;
}

export class PostgreSQLDocumentRepository implements IDocumentRepository {
  private pool: any = null;
  private initialized = false;

  async initialize(): Promise<void> {
    if (this.initialized) return;

    this.pool = getPool();
    if (!this.pool || !isDatabaseConnected()) {
      console.log('⚠️  PostgreSQL not available for DocumentRepository');
      return;
    }

    try {
      await this.pool.query(`
        CREATE TABLE IF NOT EXISTS documents (
          id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
          user_id UUID NOT NULL,
          document_type VARCHAR(50) NOT NULL,
          original_filename VARCHAR(255),
          stored_filename VARCHAR(255),
          storage_path VARCHAR(1000),
          mime_type VARCHAR(100),
          file_size INTEGER,
          checksum VARCHAR(64),
          status VARCHAR(30) DEFAULT 'uploaded',
          extraction_result JSONB,
          confirmed_fields JSONB DEFAULT '[]',
          verified_at TIMESTAMP WITH TIME ZONE,
          verified_by UUID,
          uploaded_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
          processed_at TIMESTAMP WITH TIME ZONE,
          confirmed_at TIMESTAMP WITH TIME ZONE,
          metadata JSONB DEFAULT '{}'
        )
      `);

      await this.pool.query(`
        CREATE INDEX IF NOT EXISTS idx_documents_user_id ON documents(user_id)
      `);
      await this.pool.query(`
        CREATE INDEX IF NOT EXISTS idx_documents_type ON documents(document_type)
      `);
      await this.pool.query(`
        CREATE INDEX IF NOT EXISTS idx_documents_status ON documents(status)
      `);

      this.initialized = true;
      console.log('✅ PostgreSQLDocumentRepository initialized');
    } catch (error) {
      console.error('Failed to initialize DocumentRepository:', error);
    }
  }

  async createDocument(doc: Omit<DocumentRecord, 'id' | 'uploadedAt'>): Promise<string> {
    if (!this.pool || !this.initialized) {
      const id = uuidv4();
      console.log(`[DocumentRepo] Would create document: ${id}`);
      return id;
    }

    const sql = `
      INSERT INTO documents (
        id, user_id, document_type, original_filename, stored_filename,
        storage_path, mime_type, file_size, checksum, status, metadata
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      RETURNING id
    `;

    const id = uuidv4();
    await this.pool.query(sql, [
      id,
      doc.userId,
      doc.documentType,
      doc.originalFilename,
      doc.storedFilename,
      doc.storagePath,
      doc.mimeType,
      doc.fileSize,
      doc.checksum,
      doc.status || 'uploaded',
      JSON.stringify(doc.metadata || {}),
    ]);

    return id;
  }

  async getDocument(id: string): Promise<DocumentRecord | null> {
    if (!this.pool || !this.initialized) {
      return null;
    }

    const sql = 'SELECT * FROM documents WHERE id = $1';
    const result = await this.pool.query(sql, [id]);

    if (result.rows.length === 0) return null;

    return this.rowToRecord(result.rows[0]);
  }

  async getDocumentsByUser(userId: string): Promise<DocumentRecord[]> {
    if (!this.pool || !this.initialized) {
      return [];
    }

    const sql = 'SELECT * FROM documents WHERE user_id = $1 ORDER BY uploaded_at DESC';
    const result = await this.pool.query(sql, [userId]);

    return result.rows.map(row => this.rowToRecord(row));
  }

  async getDocumentsByType(userId: string, documentType: string): Promise<DocumentRecord[]> {
    if (!this.pool || !this.initialized) {
      return [];
    }

    const sql = `
      SELECT * FROM documents 
      WHERE user_id = $1 AND document_type = $2 
      ORDER BY uploaded_at DESC
    `;
    const result = await this.pool.query(sql, [userId, documentType]);

    return result.rows.map(row => this.rowToRecord(row));
  }

  async getDocumentsByStatus(userId: string, status: string): Promise<DocumentRecord[]> {
    if (!this.pool || !this.initialized) {
      return [];
    }

    const sql = `
      SELECT * FROM documents 
      WHERE user_id = $1 AND status = $2 
      ORDER BY uploaded_at DESC
    `;
    const result = await this.pool.query(sql, [userId, status]);

    return result.rows.map(row => this.rowToRecord(row));
  }

  async updateStatus(id: string, status: string): Promise<void> {
    if (!this.pool || !this.initialized) {
      console.log(`[DocumentRepo] Would update status: ${id} -> ${status}`);
      return;
    }

    const updates: string[] = ['status = $2'];
    const params: any[] = [id, status];

    if (status === 'extracted' || status === 'needs_review') {
      updates.push('processed_at = CURRENT_TIMESTAMP');
    }

    const sql = `UPDATE documents SET ${updates.join(', ')} WHERE id = $1`;
    await this.pool.query(sql, params);
  }

  async setExtractionResult(id: string, result: any): Promise<void> {
    if (!this.pool || !this.initialized) {
      console.log(`[DocumentRepo] Would set extraction result: ${id}`);
      return;
    }

    const sql = `
      UPDATE documents 
      SET extraction_result = $2, status = 'needs_review', processed_at = CURRENT_TIMESTAMP
      WHERE id = $1
    `;
    await this.pool.query(sql, [id, JSON.stringify(result)]);
  }

  async confirmDocument(id: string, confirmedFields: any[]): Promise<void> {
    if (!this.pool || !this.initialized) {
      console.log(`[DocumentRepo] Would confirm document: ${id} with ${confirmedFields.length} fields`);
      return;
    }

    const sql = `
      UPDATE documents 
      SET confirmed_fields = $2, status = 'verified', confirmed_at = CURRENT_TIMESTAMP
      WHERE id = $1
    `;
    await this.pool.query(sql, [id, JSON.stringify(confirmedFields)]);
  }

  async rejectDocument(id: string, reason?: string): Promise<void> {
    if (!this.pool || !this.initialized) {
      console.log(`[DocumentRepo] Would reject document: ${id}`);
      return;
    }

    const sql = `
      UPDATE documents 
      SET status = 'rejected', metadata = metadata || $2
      WHERE id = $1
    `;
    await this.pool.query(sql, [id, JSON.stringify({ rejectionReason: reason })]);
  }

  async deleteDocument(id: string): Promise<void> {
    if (!this.pool || !this.initialized) {
      console.log(`[DocumentRepo] Would delete document: ${id}`);
      return;
    }

    const sql = 'DELETE FROM documents WHERE id = $1';
    await this.pool.query(sql, [id]);
  }

  private rowToRecord(row: any): DocumentRecord {
    return {
      id: row.id,
      userId: row.user_id,
      documentType: row.document_type,
      originalFilename: row.original_filename,
      storedFilename: row.stored_filename,
      storagePath: row.storage_path,
      mimeType: row.mime_type,
      fileSize: row.file_size,
      checksum: row.checksum,
      status: row.status,
      extractionResult: row.extraction_result,
      confirmedFields: row.confirmed_fields,
      verifiedAt: row.verified_at,
      verifiedBy: row.verified_by,
      uploadedAt: row.uploaded_at,
      processedAt: row.processed_at,
      confirmedAt: row.confirmed_at,
      metadata: row.metadata,
    };
  }
}

/**
 * Singleton instance
 */
let repository: IDocumentRepository | null = null;

export async function getDocumentRepository(): Promise<IDocumentRepository> {
  if (!repository) {
    repository = new PostgreSQLDocumentRepository();
    await repository.initialize();
  }
  return repository;
}
