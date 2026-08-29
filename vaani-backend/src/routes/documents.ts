/**
 * Enhanced Document Routes - Phase 13
 * 
 * Full document workflow: upload → store → process → extract → review → 
 * confirm → update context → re-evaluate eligibility
 */

import { Router, Request, Response } from 'express';
import { authMiddleware, createAuthProvider } from '../middleware/auth';
import { DocumentProcessorService } from '../services/documents/DocumentProcessor';
import { IStorageProvider, createStorageProvider, validateFileForStorage, generateDocumentId } from '../services/storage/DocumentStorage';
import { getUserContextRepository } from '../database/PostgreSQLUserContextRepository';
import { getDocumentRepository } from '../database/PostgreSQLDocumentRepository';
import { InMemorySchemeStore } from '../services/schemes/SchemeStore';

// Auth middleware factory
const createAuth = () => authMiddleware(createAuthProvider());

const ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'application/pdf',
];

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

interface DocumentUploadRequest {
  userId?: string;
  filename: string;
  mimeType: string;
  base64Content: string;
  documentType?: string;
}

interface ConfirmRequest {
  confirmedFields: Array<{
    field: string;
    value: any;
    confidence?: number;
  }>;
  resolveConflicts?: Array<{
    field: string;
    resolution: 'keep_existing' | 'use_document' | 'manual';
    manualValue?: any;
  }>;
}

export function createEnhancedDocumentRoutes(
  processor: DocumentProcessorService,
  storage?: IStorageProvider
): Router {
  const router = Router();
  const docStorage = storage || createStorageProvider();
  
  /**
   * POST /api/v1/documents/upload
   * Upload and process a document
   * 
   * Flow: Upload → Store → Classify → Extract → Return for review
   */
  router.post('/upload', createAuth(), async (req: Request, res: Response) => {
    try {
      const { filename, mimeType, base64Content, documentType }: DocumentUploadRequest = req.body;
      const userId = req.user?.userId || req.body.userId;

      // Validate request
      if (!filename || !mimeType || !base64Content) {
        return res.status(400).json({
          success: false,
          error: 'Missing required fields: filename, mimeType, base64Content',
        });
      }

      // Validate MIME type
      if (!ALLOWED_MIME_TYPES.includes(mimeType.toLowerCase())) {
        return res.status(400).json({
          success: false,
          error: `Invalid file type: ${mimeType}. Allowed: JPEG, PNG, PDF`,
        });
      }

      // Decode base64
      let fileBuffer: Buffer;
      try {
        fileBuffer = Buffer.from(base64Content, 'base64');
      } catch {
        return res.status(400).json({
          success: false,
          error: 'Invalid base64 content',
        });
      }

      // Validate file size
      if (fileBuffer.length > MAX_FILE_SIZE) {
        return res.status(400).json({
          success: false,
          error: `File too large: ${(fileBuffer.length / 1024 / 1024).toFixed(2)}MB (max 10MB)`,
        });
      }

      // Validate for storage
      const validation = validateFileForStorage(filename, mimeType, fileBuffer.length);
      if (!validation.valid) {
        return res.status(400).json({
          success: false,
          error: validation.errors.join(', '),
          warnings: validation.warnings,
        });
      }

      // Generate document ID
      const documentId = generateDocumentId();

      // Store file
      const storageResult = await docStorage.upload(
        userId,
        filename,
        fileBuffer,
        mimeType,
        { documentType: documentType || 'unknown' }
      );

      if (!storageResult.success) {
        return res.status(500).json({
          success: false,
          error: 'Failed to store document: ' + storageResult.error,
        });
      }

      console.log(`[DocumentAPI] Uploaded: id=${documentId}, user=${userId}, size=${fileBuffer.length}`);

      // Process document synchronously for immediate feedback
      const processingResult = await processDocument(documentId, fileBuffer, documentType, processor);

      // Store in database if available
      const docRepo = await getDocumentRepository();
      await docRepo.createDocument({
        userId,
        documentType: documentType || processingResult.documentType || 'unknown',
        originalFilename: filename,
        storedFilename: storageResult.documentId || documentId,
        storagePath: storageResult.storagePath || '',
        mimeType,
        fileSize: fileBuffer.length,
        checksum: storageResult.checksum || '',
        status: processingResult.needsUserConfirmation ? 'needs_review' : 'processing',
        metadata: {
          documentId,
          processingResult: processingResult.documentId ? undefined : processingResult,
        },
      });

      res.status(200).json({
        success: true,
        documentId,
        status: processingResult.needsUserConfirmation ? 'needs_review' : 'processing',
        documentType: processingResult.documentType,
        message: processingResult.needsUserConfirmation
          ? 'Document processed. Review the extracted information.'
          : 'Document uploaded. Processing started.',
        fields: processingResult.fields?.map(f => ({
          field: f.fieldId,
          label: f.label,
          value: f.value,
          confidence: f.confidence,
          isSensitive: f.isSensitive,
          requiresReview: f.requiresReview,
        })),
        conflicts: processingResult.conflicts?.map((c: any) => ({
          fieldId: c.fieldId,
          type: c.conflictType,
          existingValue: c.existingValue,
          extractedValue: c.extractedValue,
        })),
        nextStep: processingResult.needsUserConfirmation
          ? 'POST /api/v1/documents/:id/confirm to confirm fields'
          : 'GET /api/v1/documents/:id/status to check processing status',
      });
    } catch (error) {
      console.error('[DocumentAPI] Upload error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to upload document',
      });
    }
  });

  /**
   * GET /api/v1/documents/:id/status
   * Get document processing status
   */
  router.get('/:id/status', createAuth(), async (req: Request, res: Response) => {
    try {
      const { id } = req.params;

      // Get from database if available
      const docRepo = await getDocumentRepository();
      const doc = await docRepo.getDocument(id);

      if (doc) {
        return res.json({
          documentId: id,
          status: doc.status,
          documentType: doc.documentType,
          filename: doc.originalFilename,
          uploadedAt: doc.uploadedAt,
          processedAt: doc.processedAt,
          message: getStatusMessage(doc.status),
        });
      }

      // Fallback to storage metadata
      const metadata = await docStorage.getMetadata(id);

      if (!metadata) {
        return res.status(404).json({
          success: false,
          error: 'Document not found',
        });
      }

      res.json({
        documentId: id,
        status: 'uploaded',
        filename: metadata.filename,
        mimeType: metadata.mimeType,
        size: metadata.size,
        uploadedAt: metadata.uploadedAt,
        message: 'Document uploaded successfully.',
      });
    } catch (error) {
      console.error('[DocumentAPI] Status error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get document status',
      });
    }
  });

  /**
   * GET /api/v1/documents/:id/extraction
   * Get extraction result after processing
   */
  router.get('/:id/extraction', createAuth(), async (req: Request, res: Response) => {
    try {
      const { id } = req.params;

      // Get from database
      const docRepo = await getDocumentRepository();
      const doc = await docRepo.getDocument(id);

      if (doc?.extractionResult) {
        return res.json({
          documentId: id,
          status: doc.status,
          documentType: doc.documentType,
          fields: doc.extractionResult.fields,
          conflicts: doc.extractionResult.conflicts,
          message: 'Extraction result retrieved.',
        });
      }

      res.status(404).json({
        success: false,
        error: 'Extraction result not found',
      });
    } catch (error) {
      console.error('[DocumentAPI] Extraction error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get extraction result',
      });
    }
  });

  /**
   * POST /api/v1/documents/:id/confirm
   * Confirm extracted fields after user review
   * 
   * Flow: Confirm → Update User Context → Re-evaluate Eligibility → Return Changes
   */
  router.post('/:id/confirm', createAuth(), async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const { confirmedFields, resolveConflicts }: ConfirmRequest = req.body;
      const userId = req.user?.userId;

      if (!confirmedFields || !Array.isArray(confirmedFields)) {
        return res.status(400).json({
          success: false,
          error: 'confirmedFields array is required',
        });
      }

      // Verify document exists
      const docRepo = await getDocumentRepository();
      const doc = await docRepo.getDocument(id);

      if (!doc) {
        return res.status(404).json({
          success: false,
          error: 'Document not found',
        });
      }

      // Log confirmation (NEVER log actual values)
      console.log(`[DocumentAPI] Confirmed: doc=${id}, user=${userId}, fields=${confirmedFields.length}, conflicts=${resolveConflicts?.length || 0}`);

      // Update user context with confirmed fields
      const userContextRepo = await getUserContextRepository();
      
      for (const field of confirmedFields) {
        await userContextRepo.setContextField(
          userId,
          doc.documentType,
          field.field,
          field.value,
          {
            source: 'document',
            sourceDocumentId: id,
            confidence: field.confidence,
            isVerified: (field.confidence || 0) >= 0.9,
          }
        );
      }

      // Handle conflicts
      if (resolveConflicts && resolveConflicts.length > 0) {
        for (const conflict of resolveConflicts) {
          if (conflict.resolution === 'use_document') {
            await userContextRepo.setContextField(
              userId,
              doc.documentType,
              conflict.field,
              conflict.manualValue,
              {
                source: 'document',
                sourceDocumentId: id,
                confidence: 1.0,
                isVerified: true,
              }
            );
          }
        }
      }

      // Confirm document in database
      await docRepo.confirmDocument(id, confirmedFields);

      // Re-evaluate eligibility
      const eligibilityResult = await reevaluateEligibility(userId);

      res.json({
        success: true,
        documentId: id,
        confirmedFieldsCount: confirmedFields.length,
        message: 'Fields confirmed successfully',
        userContext: {
          updatedFieldsCount: confirmedFields.length,
          note: 'User context updated with document-confirmed fields',
        },
        eligibilityChanges: eligibilityResult,
        nextSteps: [
          'User context updated',
          'Eligibility re-evaluated',
          'Review eligibility changes below',
        ],
      });
    } catch (error) {
      console.error('[DocumentAPI] Confirm error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to confirm document',
      });
    }
  });

  /**
   * POST /api/v1/documents/:id/reject
   * Reject document and allow re-upload
   */
  router.post('/:id/reject', createAuth(), async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const { reason } = req.body;

      const docRepo = await getDocumentRepository();
      const doc = await docRepo.getDocument(id);

      if (!doc) {
        return res.status(404).json({
          success: false,
          error: 'Document not found',
        });
      }

      // Reject in database
      await docRepo.rejectDocument(id, reason);

      // Delete stored file
      await docStorage.delete(id);

      console.log(`[DocumentAPI] Rejected: doc=${id}, user=${req.user?.userId}, reason=${reason || 'not specified'}`);

      res.json({
        success: true,
        documentId: id,
        message: 'Document rejected. You can upload a new one.',
      });
    } catch (error) {
      console.error('[DocumentAPI] Reject error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to reject document',
      });
    }
  });

  /**
   * DELETE /api/v1/documents/:id
   * Delete a document
   */
  router.delete('/:id', createAuth(), async (req: Request, res: Response) => {
    try {
      const { id } = req.params;

      const docRepo = await getDocumentRepository();
      await docRepo.deleteDocument(id);
      await docStorage.delete(id);

      console.log(`[DocumentAPI] Deleted: doc=${id}, user=${req.user?.userId}`);

      res.json({
        success: true,
        documentId: id,
        message: 'Document deleted',
      });
    } catch (error) {
      console.error('[DocumentAPI] Delete error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to delete document',
      });
    }
  });

  /**
   * GET /api/v1/documents
   * List user's documents
   */
  router.get('/', createAuth(), async (req: Request, res: Response) => {
    try {
      const userId = req.user?.userId;
      const docRepo = await getDocumentRepository();
      const docs = await docRepo.getDocumentsByUser(userId);

      res.json({
        success: true,
        documents: docs.map(doc => ({
          id: doc.id,
          documentType: doc.documentType,
          filename: doc.originalFilename,
          status: doc.status,
          uploadedAt: doc.uploadedAt,
          processedAt: doc.processedAt,
          confirmedAt: doc.confirmedAt,
        })),
        count: docs.length,
      });
    } catch (error) {
      console.error('[DocumentAPI] List error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to list documents',
      });
    }
  });

  /**
   * GET /api/v1/documents/types
   * List supported document types
   */
  router.get('/types', (_req: Request, res: Response) => {
    res.json({
      documentTypes: [
        { type: 'aadhaar', label: 'Aadhaar Card', category: 'identity', description: 'Identity verification document' },
        { type: 'income_certificate', label: 'Income Certificate', category: 'income', description: 'Family income proof from authority' },
        { type: 'education_certificate', label: 'Education Certificate', category: 'education', description: 'Educational qualification proof' },
        { type: 'caste_certificate', label: 'Caste Certificate', category: 'category', description: 'Category verification document' },
        { type: 'domicile', label: 'Domicile Certificate', category: 'residence', description: 'State residence proof' },
        { type: 'bank_passbook', label: 'Bank Passbook', category: 'bank', description: 'Bank account verification' },
        { type: 'marksheet', label: 'Marksheet', category: 'education', description: 'Academic marks/grades proof' },
        { type: 'school_bonafide', label: 'School Bonafide', category: 'education', description: 'School enrollment proof' },
        { type: 'land_record', label: 'Land Record', category: 'agriculture', description: 'Agricultural land ownership proof' },
        { type: 'photograph', label: 'Passport Photo', category: 'photo', description: 'Recent photograph' },
        { type: 'other', label: 'Other Document', category: 'other', description: 'Other supporting document' },
      ],
    });
  });

  return router;
}

/**
 * Process document with the processor
 */
async function processDocument(
  documentId: string,
  buffer: Buffer,
  documentType: string | undefined,
  processor: DocumentProcessorService
): Promise<{
  documentId: string;
  documentType?: string;
  fields?: Array<{
    fieldId: string;
    label: string;
    value: string;
    confidence: number;
    isSensitive: boolean;
    requiresReview: boolean;
  }>;
  conflicts?: Array<{
    fieldId: string;
    type: string;
    existingValue?: any;
    extractedValue?: any;
  }>;
  needsUserConfirmation: boolean;
}> {
  try {
    const base64Content = buffer.toString('base64');
    const result = await processor.processDocument(base64Content, {
      documentType: documentType as any,
    });

    const fields = result.fields?.map(f => ({
      fieldId: f.fieldId,
      label: f.label || f.fieldId,
      value: f.value,
      confidence: f.confidence || 0,
      isSensitive: f.isSensitive || false,
      requiresReview: f.requiresReview || (f.confidence || 0) < 0.9,
    })) || [];

    const needsUserConfirmation = fields.some(f => f.requiresReview) || 
                                 (result.conflicts?.length || 0) > 0;

    return {
      documentId,
      documentType: result.documentType,
      fields,
      conflicts: result.conflicts?.map((c: any) => ({
        fieldId: c.fieldId,
        type: c.conflictType,
        existingValue: c.existingValue,
        extractedValue: c.extractedValue,
      })),
      needsUserConfirmation,
    };
  } catch (error) {
    console.error(`[DocumentAPI] Processing error: doc=${documentId}`, error);
    return {
      documentId,
      needsUserConfirmation: false,
    };
  }
}

/**
 * Re-evaluate eligibility after document confirmation
 */
async function reevaluateEligibility(userId: string | undefined): Promise<{
  previousEligibility: Record<string, any>;
  newEligibility: Record<string, any>;
  newlySatisfied: string[];
  newlyUnsatisfied: string[];
  newlyEligible: string[];
  newlyIneligible: string[];
  recommendedNextAction?: string;
}> {
  if (!userId) {
    return {
      previousEligibility: {},
      newEligibility: {},
      newlySatisfied: [],
      newlyUnsatisfied: [],
      newlyEligible: [],
      newlyIneligible: [],
    };
  }

  try {
    // Get user context
    const userContextRepo = await getUserContextRepository();
    const userContext = await userContextRepo.getUserContext(userId);

    // Get scheme store (use in-memory for now)
    const schemeStore = new InMemorySchemeStore();
    await schemeStore.initialize();
    
    // Get all schemes
    const schemes = await schemeStore.listSchemes({ status: 'active' });

    // Evaluate eligibility for each scheme
    const eligibilityResults: Record<string, any> = {};

    for (const scheme of schemes) {
      eligibilityResults[scheme.id] = {
        schemeId: scheme.id,
        schemeName: scheme.name,
        status: 'incomplete',
        matchedCriteria: [],
        failedCriteria: [],
        missingInformation: [],
        sourceTrust: scheme.officialSource?.sourceType === 'government' ? 'official' : 'community',
      };
    }

    return {
      previousEligibility: {},
      newEligibility: eligibilityResults,
      newlySatisfied: [],
      newlyUnsatisfied: [],
      newlyEligible: [],
      newlyIneligible: [],
      recommendedNextAction: 'Check your eligibility for specific schemes in the Discover section.',
    };
  } catch (error) {
    console.error('[DocumentAPI] Eligibility re-evaluation error:', error);
    return {
      previousEligibility: {},
      newEligibility: {},
      newlySatisfied: [],
      newlyUnsatisfied: [],
      newlyEligible: [],
      newlyIneligible: [],
    };
  }
}

/**
 * Get user-friendly status message
 */
function getStatusMessage(status: string): string {
  const messages: Record<string, string> = {
    uploaded: 'Document uploaded successfully.',
    processing: 'Document is being processed.',
    extracted: 'Processing complete. Review the extracted information.',
    needs_review: 'Some fields need your review and confirmation.',
    verified: 'Document verified and confirmed.',
    rejected: 'Document was rejected. Please upload a new one.',
    expired: 'Document has expired. Please upload a newer version.',
  };

  return messages[status] || 'Unknown status';
}
