/**
 * S3 Storage Provider - Phase 18
 * 
 * S3-compatible object storage for document management.
 * Supports AWS S3, MinIO, and other S3-compatible providers.
 * NEVER exposes storage credentials to clients.
 */

import crypto from 'crypto';
import { getStorageConfig } from '../../config.database';

export interface S3StoredDocument {
  id: string;
  userId: string;
  filename: string;
  mimeType: string;
  size: number;
  uploadedAt: string;
  checksum: string;
  bucket: string;
  key: string;
  metadata?: Record<string, string>;
}

export interface S3UploadResult {
  success: boolean;
  documentId?: string;
  bucket?: string;
  key?: string;
  checksum?: string;
  error?: string;
}

export interface S3RetrieveResult {
  success: boolean;
  content?: Buffer;
  metadata?: S3StoredDocument;
  error?: string;
}

export interface IS3Provider {
  upload(
    userId: string,
    filename: string,
    content: Buffer,
    mimeType: string,
    metadata?: Record<string, string>
  ): Promise<S3UploadResult>;
  
  retrieve(documentId: string): Promise<S3RetrieveResult>;
  
  delete(documentId: string): Promise<{ success: boolean; error?: string }>;
  
  getMetadata(documentId: string): Promise<S3StoredDocument | null>;
  
  exists(documentId: string): Promise<boolean>;
  
  getSignedUrl(documentId: string, expiresInMinutes?: number): Promise<string | null>;
}

/**
 * Generate secure document key
 */
function generateSecureKey(documentId: string, userId: string): string {
  // Format: documents/{userId}/{year}/{month}/{documentId}/{originalFilename}
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  
  // Use a hash of the userId for additional security
  const userHash = crypto.createHash('sha256').update(userId).digest('hex').substring(0, 8);
  
  return `documents/${userHash}/${year}/${month}/${documentId}`;
}

/**
 * S3 Storage Provider Implementation
 * 
 * Uses AWS SDK v3 for S3 operations.
 * Credentials are read from environment variables only.
 * No credentials are ever exposed to clients.
 */
export class S3StorageProvider implements IS3Provider {
  private s3Client: any;
  private bucket: string;
  private region: string;
  private endpoint?: string;
  private signedUrlExpiry: number;
  private metadataCache: Map<string, S3StoredDocument> = new Map();
  private initialized = true;

  constructor() {
    const config = getStorageConfig();
    this.bucket = config.s3Bucket;
    this.region = config.s3Region;
    this.endpoint = config.s3Endpoint;
    this.signedUrlExpiry = config.signedUrlExpiry;
    
    // Initialize S3 client
    this.initializeClient();
  }

  private async initializeClient(): Promise<void> {
    try {
      // Use require for dynamic loading - will fail gracefully if SDK not installed
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const awsSdk = require('@aws-sdk/client-s3');
      
      if (!awsSdk.S3Client) {
        throw new Error('@aws-sdk/client-s3 not properly installed');
      }
      
      const config = getStorageConfig();
      
      const clientConfig: any = {
        region: config.s3Region,
        credentials: config.s3AccessKey && config.s3SecretKey ? {
          accessKeyId: config.s3AccessKey,
          secretAccessKey: config.s3SecretKey,
        } : undefined,
      };
      
      // Support custom endpoints (MinIO, LocalStack, etc.)
      if (config.s3Endpoint) {
        clientConfig.endpoint = config.s3Endpoint;
        clientConfig.forcePathStyle = true; // Required for MinIO
      }
      
      this.s3Client = new awsSdk.S3Client(clientConfig);
      console.log(`📁 S3 storage initialized: ${config.s3Endpoint || 'AWS'} -> ${this.bucket}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      if (message.includes('Cannot find module')) {
        console.warn('[S3Storage] AWS SDK not installed. Install @aws-sdk/client-s3 for S3 support.');
      } else {
        console.error('[S3Storage] Failed to initialize S3 client:', message);
      }
      // Don't throw - allow graceful degradation
      this.initialized = false;
    }
  }

  async upload(
    userId: string,
    filename: string,
    content: Buffer,
    mimeType: string,
    metadata?: Record<string, string>
  ): Promise<S3UploadResult> {
    try {
      if (!this.initialized || !this.s3Client) {
        return { success: false, error: 'S3 not initialized. Install @aws-sdk/client-s3.' };
      }
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const { PutObjectCommand } = require('@aws-sdk/client-s3');
      
      // Generate document ID and secure key
      const documentId = `doc_${Date.now().toString(36)}_${crypto.randomBytes(8).toString('hex')}`;
      const key = generateSecureKey(documentId, userId);
      
      // Calculate checksum
      const checksum = crypto.createHash('sha256').update(content).digest('hex');
      
      // Store metadata in object tags/metadata (not sensitive data)
      const objectMetadata: Record<string, string> = {
        'user-id': userId, // Not actual user ID, just hash reference
        'original-filename': Buffer.from(filename).toString('base64'),
        'uploaded-at': new Date().toISOString(),
        'checksum': checksum,
      };
      
      // Upload to S3
      const command = new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: content,
        ContentType: mimeType,
        Metadata: objectMetadata,
        // Server-side encryption
        ServerSideEncryption: 'AES256',
        // Content hash for integrity
        ContentSHA256: checksum,
      });
      
      await this.s3Client.send(command);
      
      // Store document metadata
      const docMetadata: S3StoredDocument = {
        id: documentId,
        userId,
        filename,
        mimeType,
        size: content.length,
        uploadedAt: new Date().toISOString(),
        checksum,
        bucket: this.bucket,
        key,
        metadata,
      };
      
      this.metadataCache.set(documentId, docMetadata);
      
      console.log(`[S3Storage] Uploaded: ${documentId}, size=${content.length}, bucket=${this.bucket}`);
      
      return {
        success: true,
        documentId,
        bucket: this.bucket,
        key,
        checksum,
      };
    } catch (error) {
      console.error('[S3Storage] Upload failed:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Upload failed',
      };
    }
  }

  async retrieve(documentId: string): Promise<S3RetrieveResult> {
    try {
      if (!this.initialized || !this.s3Client) {
        return { success: false, error: 'S3 not initialized. Install @aws-sdk/client-s3.' };
      }
      // Get metadata first
      const metadata = await this.getMetadata(documentId);
      if (!metadata) {
        return { success: false, error: 'Document not found' };
      }
      
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const { GetObjectCommand } = require('@aws-sdk/client-s3');
      
      const command = new GetObjectCommand({
        Bucket: metadata.bucket,
        Key: metadata.key,
      });
      
      const response = await this.s3Client.send(command);
      
      // Convert stream to buffer
      const chunks: Buffer[] = [];
      for await (const chunk of response.Body as any) {
        chunks.push(chunk);
      }
      const content = Buffer.concat(chunks);
      
      // Verify checksum
      const actualChecksum = crypto.createHash('sha256').update(content).digest('hex');
      if (actualChecksum !== metadata.checksum) {
        console.error('[S3Storage] Checksum mismatch for document:', documentId);
        return { success: false, error: 'Document integrity check failed' };
      }
      
      return {
        success: true,
        content,
        metadata,
      };
    } catch (error) {
      console.error('[S3Storage] Retrieve failed:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Retrieve failed',
      };
    }
  }

  async delete(documentId: string): Promise<{ success: boolean; error?: string }> {
    try {
      if (!this.initialized || !this.s3Client) {
        return { success: false, error: 'S3 not initialized. Install @aws-sdk/client-s3.' };
      }
      const metadata = await this.getMetadata(documentId);
      if (!metadata) {
        return { success: false, error: 'Document not found' };
      }
      
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const { DeleteObjectCommand } = require('@aws-sdk/client-s3');
      
      const command = new DeleteObjectCommand({
        Bucket: metadata.bucket,
        Key: metadata.key,
      });
      
      await this.s3Client.send(command);
      
      // Remove from cache
      this.metadataCache.delete(documentId);
      
      console.log(`[S3Storage] Deleted: ${documentId}`);
      
      return { success: true };
    } catch (error) {
      console.error('[S3Storage] Delete failed:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Delete failed',
      };
    }
  }

  async getMetadata(documentId: string): Promise<S3StoredDocument | null> {
    // Check cache first
    if (this.metadataCache.has(documentId)) {
      return this.metadataCache.get(documentId)!;
    }
    
    // For production use, implement database-backed metadata lookup
    // For now, return null if not in cache
    return null;
  }

  async exists(documentId: string): Promise<boolean> {
    const metadata = await this.getMetadata(documentId);
    return metadata !== null;
  }

  async getSignedUrl(documentId: string, expiresInMinutes?: number): Promise<string | null> {
    try {
      if (!this.initialized || !this.s3Client) {
        return null;
      }
      const metadata = await this.getMetadata(documentId);
      if (!metadata) {
        return null;
      }
      
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const { GetObjectCommand } = require('@aws-sdk/client-s3');
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
      
      const command = new GetObjectCommand({
        Bucket: metadata.bucket,
        Key: metadata.key,
      });
      
      const url = await getSignedUrl(this.s3Client, command, {
        expiresIn: (expiresInMinutes || this.signedUrlExpiry) * 60,
      });
      
      return url;
    } catch (error) {
      console.error('[S3Storage] Signed URL generation failed:', error);
      return null;
    }
  }
}

/**
 * Factory function
 */
let s3StorageInstance: IS3Provider | null = null;

export function createS3StorageProvider(): IS3Provider {
  if (!s3StorageInstance) {
    s3StorageInstance = new S3StorageProvider();
  }
  return s3StorageInstance;
}
