/**
 * Document Processing Routes - Phase 6
 * 
 * Backend API for document processing with real Gemini Vision.
 * DO NOT expose storage credentials to clients.
 */

import { Router, Request, Response } from 'express';
import { DocumentProcessorService, DocumentConflict, DocumentProcessingResult } from '../services/documents/DocumentProcessor';

interface DocumentProcessingRequest {
  imageBase64: string;
  documentType?: string;
  existingData?: Record<string, string>;
}

interface ConfirmExtractionRequest {
  documentId: string;
  confirmedFields: Array<{
    fieldId: string;
    value: string;
  }>;
  resolveConflicts?: Array<{
    fieldId: string;
    choice: 'existing' | 'extracted' | 'manual';
    manualValue?: string;
  }>;
}

interface RejectDocumentRequest {
  documentId: string;
  reason?: string;
}

export function createDocumentRoutes(processor: DocumentProcessorService): Router {
  const router = Router();

  /**
   * POST /api/v1/documents/classify
   * Classify a document (without full extraction)
   */
  router.post('/classify', async (req: Request, res: Response) => {
    try {
      const { imageBase64 }: { imageBase64: string } = req.body;

      if (!imageBase64) {
        return res.status(400).json({
          error: 'imageBase64 is required',
        });
      }

      // Validate base64 size (max 10MB)
      if (imageBase64.length > 10 * 1024 * 1024) {
        return res.status(400).json({
          error: 'Image too large. Maximum size is 10MB.',
        });
      }

      // Classify document
      const classification = await processor['ocrProvider'].classifyDocument(imageBase64);

      // Log only metadata (never log content)
      console.log(`[DocumentAPI] Classified: type=${classification.documentType}, confidence=${classification.confidence.toFixed(2)}`);

      res.json({
        documentType: classification.documentType,
        confidence: classification.confidence,
        suggestions: classification.suggestions,
      });
    } catch (error) {
      console.error('[DocumentAPI] Classification error:', error instanceof Error ? error.message : 'Unknown');
      res.status(500).json({
        error: 'Failed to classify document',
      });
    }
  });

  /**
   * POST /api/v1/documents/process
   * Full document processing: classify + extract + validate + detect conflicts
   */
  router.post('/process', async (req: Request, res: Response) => {
    try {
      const { imageBase64, documentType, existingData }: DocumentProcessingRequest = req.body;

      if (!imageBase64) {
        return res.status(400).json({
          error: 'imageBase64 is required',
        });
      }

      // Validate base64 size (max 10MB)
      if (imageBase64.length > 10 * 1024 * 1024) {
        return res.status(400).json({
          error: 'Image too large. Maximum size is 10MB.',
        });
      }

      // Process document through full pipeline
      const result: DocumentProcessingResult = await processor.processDocument(imageBase64, existingData);

      // Log only metadata (never log content)
      console.log(`[DocumentAPI] Processed: documentId=${result.documentId}, type=${result.documentType}, fields=${result.fields.length}, conflicts=${result.conflicts.length}`);

      // Build response (redact sensitive values)
      const response = {
        documentId: result.documentId,
        documentType: result.documentType,
        typeConfidence: result.typeConfidence,
        fields: result.fields.map(f => ({
          fieldId: f.fieldId,
          label: f.label,
          value: f.isSensitive ? '[REDACTED]' : f.value,
          confidence: f.confidence,
          requiresReview: f.requiresReview,
        })),
        extractor: result.extractor,
        extractedAt: result.extractedAt,
        warnings: result.warnings,
        lowConfidenceFields: result.lowConfidenceFields,
        conflicts: result.conflicts.map(c => ({
          fieldId: c.fieldId,
          fieldLabel: c.fieldLabel,
          existingValue: '[SAVED]', // Don't reveal actual values
          extractedValue: c.extractedValue ? '[DOCUMENT]' : null, // Don't reveal actual values
          conflictType: c.conflictType,
          requiresUserDecision: c.requiresUserDecision,
        })),
        needsUserConfirmation: result.needsUserConfirmation,
        processingMetadata: result.processingMetadata,
      };

      res.json(response);
    } catch (error) {
      console.error('[DocumentAPI] Processing error:', error instanceof Error ? error.message : 'Unknown');
      res.status(500).json({
        error: 'Failed to process document',
      });
    }
  });

  /**
   * POST /api/v1/documents/confirm
   * User confirms extracted values and triggers eligibility re-evaluation
   */
  router.post('/confirm', async (req: Request, res: Response) => {
    try {
      const { documentId, confirmedFields, resolveConflicts }: ConfirmExtractionRequest = req.body;

      if (!documentId || !confirmedFields) {
        return res.status(400).json({
          error: 'documentId and confirmedFields are required',
        });
      }

      if (!Array.isArray(confirmedFields) || confirmedFields.length === 0) {
        return res.status(400).json({
          error: 'confirmedFields must be a non-empty array',
        });
      }

      // Validate confirmed fields
      for (const field of confirmedFields) {
        if (!field.fieldId || typeof field.value === 'undefined') {
          return res.status(400).json({
            error: 'Each confirmedField must have fieldId and value',
          });
        }
      }

      // Log only metadata (never log actual values)
      console.log(`[DocumentAPI] User confirmed: documentId=${documentId}, fields=${confirmedFields.length}`);

      // Note: In a real implementation, this would:
      // 1. Store confirmed values
      // 2. Trigger eligibility re-evaluation
      // 3. Return updated eligibility results

      res.json({
        success: true,
        documentId,
        confirmedFieldsCount: confirmedFields.length,
        message: 'Field values confirmed successfully',
        nextSteps: [
          'Update user context with confirmed values',
          'Re-evaluate eligibility for matching schemes',
          'Update Discover screen with new eligibility results',
        ],
        // In production, include re-evaluation results here:
        // eligibilityResults: [...],
        // newlyEligibleSchemes: [...],
        // recommendedNextAction: {...},
      });
    } catch (error) {
      console.error('[DocumentAPI] Confirmation error:', error instanceof Error ? error.message : 'Unknown');
      res.status(500).json({
        error: 'Failed to confirm document',
      });
    }
  });

  /**
   * POST /api/v1/documents/reject
   * User rejects/re-uploads document
   */
  router.post('/reject', async (req: Request, res: Response) => {
    try {
      const { documentId, reason }: RejectDocumentRequest = req.body;

      if (!documentId) {
        return res.status(400).json({
          error: 'documentId is required',
        });
      }

      // Log only metadata (never log reasons which might contain user input)
      console.log(`[DocumentAPI] Document ${documentId} rejected. Reason type: ${reason ? 'provided' : 'not specified'}`);

      res.json({
        success: true,
        documentId,
        message: 'Document rejected. Please upload a new one.',
      });
    } catch (error) {
      console.error('[DocumentAPI] Rejection error:', error instanceof Error ? error.message : 'Unknown');
      res.status(500).json({
        error: 'Failed to reject document',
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
        { type: 'aadhaar', label: 'Aadhaar Card', description: 'UIDAI issued Aadhaar' },
        { type: 'income_certificate', label: 'Income Certificate', description: 'Income proof from authority' },
        { type: 'education_certificate', label: 'Education Certificate', description: 'School/college leaving certificate' },
        { type: 'caste_certificate', label: 'Caste Certificate', description: 'Category certificate' },
        { type: 'domicile', label: 'Domicile Certificate', description: 'Residence proof' },
        { type: 'bank_passbook', label: 'Bank Passbook', description: 'First page of passbook/statement' },
        { type: 'marksheet', label: 'Marksheet', description: 'Latest marksheet' },
        { type: 'school_bonafide', label: 'School Bonafide', description: 'Student enrollment certificate' },
        { type: 'land_record', label: 'Land Record', description: '7-12 extract' },
        { type: 'photograph', label: 'Passport Photo', description: 'Recent passport size photo' },
        { type: 'other', label: 'Other Document', description: 'Any other document' },
      ],
    });
  });

  /**
   * GET /api/v1/documents/:documentId/status
   * Get document processing status
   */
  router.get('/:documentId/status', (req: Request, res: Response) => {
    const { documentId } = req.params;

    // In a real implementation, this would fetch from a database
    // For now, return a placeholder
    console.log(`[DocumentAPI] Status check: documentId=${documentId}`);

    res.json({
      documentId,
      status: 'unknown',
      message: 'Document status endpoint - implement with database',
    });
  });

  return router;
}
