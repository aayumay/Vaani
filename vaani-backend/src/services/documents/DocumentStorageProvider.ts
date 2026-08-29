/**
 * DocumentStorageProvider - Phase 6
 * 
 * Production-ready document storage abstraction.
 * DO NOT hard-code specific storage providers.
 * DO NOT expose storage credentials to clients.
 */

export interface StoredDocument {
  id: string;
  userId: string;
  filename: string;
  mimeType: string;
  size: number;
  uploadedAt: string;
  processedAt?: string;
  checksum: string;
  metadata?: Record<string, string>;
}

export interface StorageUploadResult {
  success: boolean;
  documentId?: string;
  storageUrl?: string;
  error?: string;
}

export interface StorageRetrieveResult {
  success: boolean;
  content?: Buffer | string;
  metadata?: StoredDocument;
  error?: string;
}

/**
 * Document Storage Provider Interface
 * 
 * Implementations:
 * - LocalStorageProvider (development)
 * - S3StorageProvider (production-ready, requires credentials)
 * - InMemoryStorageProvider (testing)
 */
export interface IDocumentStorageProvider {
  /**
   * Upload a document
   */
  upload(
    userId: string,
    filename: string,
    content: Buffer | string,
    mimeType: string,
    metadata?: Record<string, string>
  ): Promise<StorageUploadResult>;

  /**
   * Retrieve a document by ID
   */
  retrieve(documentId: string): Promise<StorageRetrieveResult>;

  /**
   * Delete a document
   */
  delete(documentId: string): Promise<{ success: boolean; error?: string }>;

  /**
   * Get document metadata
   */
  getMetadata(documentId: string): Promise<StoredDocument | null>;

  /**
   * Check if document exists
   */
  exists(documentId: string): Promise<boolean>;

  /**
   * Generate a signed URL for secure access (optional)
   */
  getSignedUrl?(documentId: string, expiresInMinutes?: number): Promise<string | null>;
}

/**
 * Validate file before storage
 */
export interface FileValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

const ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'application/pdf',
];

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

/**
 * Validate file for storage
 */
export function validateFileForStorage(
  filename: string,
  mimeType: string,
  size: number
): FileValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  // Check MIME type
  if (!ALLOWED_MIME_TYPES.includes(mimeType.toLowerCase())) {
    errors.push(`File type "${mimeType}" is not allowed. Allowed types: ${ALLOWED_MIME_TYPES.join(', ')}`);
  }

  // Check file size
  if (size > MAX_FILE_SIZE) {
    errors.push(`File size exceeds maximum of ${MAX_FILE_SIZE / (1024 * 1024)}MB`);
  }

  if (size < 1000) {
    warnings.push('File size is very small - may be corrupted');
  }

  // Check filename
  if (!filename || filename.length < 3) {
    errors.push('Filename is too short');
  }

  // Check for suspicious extensions
  const suspiciousExtensions = ['.exe', '.sh', '.bat', '.cmd', '.js', '.php', '.html'];
  const ext = filename.toLowerCase().split('.').pop();
  if (ext && suspiciousExtensions.includes(`.${ext}`)) {
    errors.push(`File extension ".${ext}" is not allowed for security reasons`);
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

/**
 * Generate document ID
 */
export function generateDocumentId(): string {
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).substring(2, 8);
  return `doc_${timestamp}_${random}`;
}

/**
 * Generate checksum for content
 */
export async function generateContentChecksum(content: Buffer | string): Promise<string> {
  const encoder = new TextEncoder();
  const data = typeof content === 'string' ? encoder.encode(content) : new Uint8Array(content);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Extract file extension from filename
 */
export function getFileExtension(filename: string): string {
  const parts = filename.toLowerCase().split('.');
  return parts.length > 1 ? parts[parts.length - 1] : '';
}
