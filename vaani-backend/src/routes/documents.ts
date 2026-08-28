/**
 * Document Processing Routes - Phase 5
 * 
 * Backend API for document processing.
 * DO NOT expose storage credentials to clients.
 */

import { Router, Request, Response } from 'express';
import { DocumentProcessorService, DocumentClassification, ExtractedField } from '../services/documents/DocumentProcessor';

interface DocumentProcessingRequest {
  imageBase64: string;
  documentType?: string; // Optional - if user specifies expected type
}

interface DocumentClassificationRequest {
  imageBase64: string;
}

interface DocumentExtractionRequest {
  imageBase64: string;
  documentType: string;
}

interface ConfirmExtractionRequest {
  documentId: string;
  confirmedFields: Array<{
    fieldId: string;
    value: string;
  }>;
}

export function createDocumentRoutes(processor: DocumentProcessorService): Router {
  const router = Router();

  /**
   * POST /api/v1/documents/classify
   * Classify a document (without full extraction)
   */
  router.post('/classify', async (req: Request, res: Response) => {
    try {
      const { imageBase64 }: DocumentClassificationRequest = req.body;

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

      // Process document
      const classification = await processor['ocrProvider'].classifyDocument(imageBase64);

      res.json({
        documentType: classification.documentType,
        confidence: classification.confidence,
        suggestions: classification.suggestions,
      });
    } catch (error) {
      console.error('Document classification error:', error);
      res.status(500).json({
        error: 'Failed to classify document',
      });
    }
  });

  /**
   * POST /api/v1/documents/process
   * Full document processing: classify + extract
   */
  router.post('/process', async (req: Request, res: Response) => {
    try {
      const { imageBase64, documentType }: DocumentProcessingRequest = req.body;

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

      // Classify first
      const classification = await processor['ocrProvider'].classifyDocument(imageBase64);
      
      // Extract fields
      const extraction = await processor['ocrProvider'].extractFields(
        imageBase64,
        documentType as any || classification.documentType
      );

      // Post-process
      const processedExtraction = processor.postProcessExtraction(extraction, classification);

      // Log only metadata (never log actual content)
      console.log(`[DocumentAPI] Processed: type=${processedExtraction.documentType}, confidence=${processedExtraction.typeConfidence.toFixed(2)}, fields=${processedExtraction.fields.length}`);

      res.json({
        documentId: `doc_${Date.now()}`,
        documentType: processedExtraction.documentType,
        typeConfidence: processedExtraction.typeConfidence,
        fields: processedExtraction.fields.map(f => ({
          fieldId: f.fieldId,
          label: f.label,
          value: f.isSensitive ? '[REDACTED]' : f.value,
          confidence: f.confidence,
          requiresReview: f.requiresReview,
        })),
        extractor: processedExtraction.extractor,
        extractedAt: processedExtraction.extractedAt,
        warnings: processedExtraction.warnings,
        lowConfidenceFields: processedExtraction.lowConfidenceFields,
        needsUserConfirmation: processedExtraction.warnings.length > 0 || 
                              processedExtraction.lowConfidenceFields.length > 0,
      });
    } catch (error) {
      console.error('Document processing error:', error);
      res.status(500).json({
        error: 'Failed to process document',
      });
    }
  });

  /**
   * POST /api/v1/documents/confirm
   * User confirms extracted values
   */
  router.post('/confirm', async (req: Request, res: Response) => {
    try {
      const { documentId, confirmedFields }: ConfirmExtractionRequest = req.body;

      if (!documentId || !confirmedFields) {
        return res.status(400).json({
          error: 'documentId and confirmedFields are required',
        });
      }

      // In production, this would:
      // 1. Validate the documentId exists
      // 2. Update the database with confirmed values
      // 3. Trigger eligibility re-evaluation
      // 4. Update application drafts if applicable

      console.log(`[DocumentAPI] User confirmed fields for document ${documentId}: ${confirmedFields.length} fields`);

      res.json({
        success: true,
        documentId,
        confirmedFieldsCount: confirmedFields.length,
        message: 'Field values confirmed successfully',
        nextSteps: [
          'Update user context with confirmed values',
          'Re-evaluate eligibility',
          'Update application drafts',
        ],
      });
    } catch (error) {
      console.error('Document confirmation error:', error);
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
      const { documentId, reason }: { documentId: string; reason?: string } = req.body;

      if (!documentId) {
        return res.status(400).json({
          error: 'documentId is required',
        });
      }

      console.log(`[DocumentAPI] Document ${documentId} rejected. Reason: ${reason || 'Not specified'}`);

      res.json({
        success: true,
        documentId,
        message: 'Document rejected. Please upload a new one.',
      });
    } catch (error) {
      console.error('Document rejection error:', error);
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

  return router;
}
