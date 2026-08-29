/**
 * Document Storage Provider - Phase 13
 * 
 * Local storage implementation for document management.
 * Production S3 support can be added when @aws-sdk packages are available.
 */

import { v4 as uuidv4 } from 'uuid';
import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';

export interface StoredDocument {
  id: string;
  userId: string;
  filename: string;
  mimeType: string;
  size: number;
  uploadedAt: string;
  checksum: string;
  storagePath: string;
  metadata?: Record<string, string>;
}

export interface StorageUploadResult {
  success: boolean;
  documentId?: string;
  storagePath?: string;
  checksum?: string;
  error?: string;
}

export interface StorageRetrieveResult {
  success: boolean;
  content?: Buffer;
  metadata?: StoredDocument;
  error?: string;
}

export interface IStorageProvider {
  upload(
    userId: string,
    filename: string,
    content: Buffer,
    mimeType: string,
    metadata?: Record<string, string>
  ): Promise<StorageUploadResult>;
  
  retrieve(documentId: string): Promise<StorageRetrieveResult>;
  
  delete(documentId: string): Promise<{ success: boolean; error?: string }>;
  
  getMetadata(documentId: string): Promise<StoredDocument | null>;
  
  exists(documentId: string): Promise<boolean>;
  
  getSignedUrl?(documentId: string, expiresInMinutes?: number): Promise<string | null>;
}

export class LocalStorageProvider implements IStorageProvider {
  private storagePath: string;
  private metadataDir: string;

  constructor(customPath?: string) {
    this.storagePath = customPath || path.join(process.cwd(), 'storage', 'documents');
    this.metadataDir = path.join(this.storagePath, '.metadata');
  }

  async initialize(): Promise<void> {
    await fs.mkdir(this.storagePath, { recursive: true });
    await fs.mkdir(this.metadataDir, { recursive: true });
    console.log(`📁 Local storage initialized at: ${this.storagePath}`);
  }

  async upload(
    userId: string,
    filename: string,
    content: Buffer,
    mimeType: string,
    metadata?: Record<string, string>
  ): Promise<StorageUploadResult> {
    try {
      const documentId = uuidv4();
      const ext = path.extname(filename);
      const storedFilename = `${documentId}${ext}`;
      const storagePath = path.join(this.storagePath, storedFilename);
      
      // Calculate checksum
      const checksum = crypto.createHash('sha256').update(content).digest('hex');
      
      // Save file
      await fs.writeFile(storagePath, content);
      
      // Save metadata
      const docMetadata: StoredDocument = {
        id: documentId,
        userId,
        filename,
        mimeType,
        size: content.length,
        uploadedAt: new Date().toISOString(),
        checksum,
        storagePath,
        metadata,
      };
      
      await this.saveMetadata(documentId, docMetadata);
      
      console.log(`[Storage] Uploaded: ${documentId}, size=${content.length}`);
      
      return {
        success: true,
        documentId,
        storagePath,
        checksum,
      };
    } catch (error) {
      console.error('[Storage] Upload failed:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Upload failed',
      };
    }
  }

  async retrieve(documentId: string): Promise<StorageRetrieveResult> {
    try {
      const metadata = await this.getMetadata(documentId);
      if (!metadata) {
        return { success: false, error: 'Document not found' };
      }
      
      const content = await fs.readFile(metadata.storagePath);
      
      return {
        success: true,
        content,
        metadata,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Retrieve failed',
      };
    }
  }

  async delete(documentId: string): Promise<{ success: boolean; error?: string }> {
    try {
      const metadata = await this.getMetadata(documentId);
      if (!metadata) {
        return { success: false, error: 'Document not found' };
      }
      
      // Delete file
      await fs.unlink(metadata.storagePath);
      
      // Delete metadata
      const metadataPath = path.join(this.metadataDir, `${documentId}.json`);
      await fs.unlink(metadataPath);
      
      console.log(`[Storage] Deleted: ${documentId}`);
      
      return { success: true };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Delete failed',
      };
    }
  }

  async getMetadata(documentId: string): Promise<StoredDocument | null> {
    try {
      const metadataPath = path.join(this.metadataDir, `${documentId}.json`);
      const data = await fs.readFile(metadataPath, 'utf-8');
      return JSON.parse(data);
    } catch {
      return null;
    }
  }

  async exists(documentId: string): Promise<boolean> {
    const metadata = await this.getMetadata(documentId);
    if (!metadata) return false;
    
    try {
      await fs.access(metadata.storagePath);
      return true;
    } catch {
      return false;
    }
  }

  async getSignedUrl(documentId: string, _expiresInMinutes?: number): Promise<string | null> {
    // Local storage doesn't need signed URLs
    const metadata = await this.getMetadata(documentId);
    return metadata ? metadata.storagePath : null;
  }

  private async saveMetadata(documentId: string, metadata: StoredDocument): Promise<void> {
    const metadataPath = path.join(this.metadataDir, `${documentId}.json`);
    await fs.writeFile(metadataPath, JSON.stringify(metadata, null, 2));
  }
}

/**
 * File validation utilities
 */
export const ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'application/pdf',
];

export const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

export function validateFileForStorage(
  filename: string,
  mimeType: string,
  size: number
): { valid: boolean; errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];

  // Check MIME type
  if (!ALLOWED_MIME_TYPES.includes(mimeType.toLowerCase())) {
    errors.push(`File type "${mimeType}" is not allowed. Allowed: ${ALLOWED_MIME_TYPES.join(', ')}`);
  }

  // Check size
  if (size > MAX_FILE_SIZE) {
    errors.push(`File exceeds ${MAX_FILE_SIZE / (1024 * 1024)}MB limit`);
  }
  if (size < 1000) {
    warnings.push('File is very small - may be corrupted');
  }

  // Check filename
  if (!filename || filename.length < 3) {
    errors.push('Filename is too short');
  }

  // Check for suspicious extensions
  const suspiciousExtensions = ['.exe', '.sh', '.bat', '.cmd', '.js', '.php', '.html'];
  const ext = filename.toLowerCase().split('.').pop();
  if (ext && suspiciousExtensions.includes(`.${ext}`)) {
    errors.push(`Extension ".${ext}" is not allowed`);
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

export function generateDocumentId(): string {
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).substring(2, 8);
  return `doc_${timestamp}_${random}`;
}

/**
 * Factory function
 */
let storageInstance: IStorageProvider | null = null;

export function createStorageProvider(): IStorageProvider {
  if (!storageInstance) {
    storageInstance = new LocalStorageProvider();
    (storageInstance as LocalStorageProvider).initialize();
  }
  return storageInstance;
}
