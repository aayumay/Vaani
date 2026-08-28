/**
 * DocumentProcessor — processes uploaded documents
 * 
 * Pipeline:
 * 1. Validate file
 * 2. Classify document type
 * 3. Extract fields (mock implementation)
 * 4. Score confidence
 * 5. Return extraction result
 * 
 * Privacy: No document content is logged.
 */

import type {
  DocumentExtraction,
  DocumentType,
  ExtractedField,
} from './documentTypes';
import { documentStore } from './documentStore';

export interface ProcessingResult {
  documentId: string;
  success: boolean;
  extraction?: DocumentExtraction;
  error?: string;
}

export class DocumentProcessor {
  /**
   * Process an uploaded document
   */
  async process(documentId: string, _fileUri: string): Promise<ProcessingResult> {
    const doc = documentStore.getDocument(documentId);
    if (!doc) {
      return { documentId, success: false, error: 'Document not found' };
    }

    try {
      // Update status to processing
      documentStore.updateDocumentStatus(documentId, 'processing');

      // Classify document type
      const typeResult = await this.classifyDocument(documentId, doc.type);
      
      // Extract fields
      const fields = await this.extractFields(documentId, typeResult.type);
      
      // Create extraction result
      const extraction: DocumentExtraction = {
        documentId,
        documentType: typeResult.type,
        typeConfidence: typeResult.confidence,
        fields,
        extractor: 'mock',
        extractedAt: new Date().toISOString(),
        warnings: typeResult.confidence < 0.8
          ? ['Document type classification confidence is low. Please verify.']
          : [],
      };

      // Store extraction
      documentStore.setExtraction(documentId, extraction);

      // Log only metadata (no content)
      console.log(`[DocumentProcessor] Processed ${documentId}: type=${typeResult.type}, confidence=${typeResult.confidence.toFixed(2)}`);

      return { documentId, success: true, extraction };
    } catch (error) {
      console.error(`[DocumentProcessor] Error processing ${documentId}:`, error);
      documentStore.updateDocumentStatus(documentId, 'rejected');
      return {
        documentId,
        success: false,
        error: error instanceof Error ? error.message : 'Processing failed',
      };
    }
  }

  /**
   * Classify the document type
   * Mock implementation — returns the provided type with simulated confidence
   */
  private async classifyDocument(
    documentId: string,
    declaredType: DocumentType
  ): Promise<{ type: DocumentType; confidence: number }> {
    // Simulate processing time
    await this.delay(800);

    // Mock classification — in production this would use OCR/AI
    // Simulate confidence based on declared type
    const baseConfidence = 0.85 + Math.random() * 0.12;
    
    // Log only documentId and type (no content)
    console.log(`[DocumentClassifier] Classified ${documentId} as ${declaredType}`);
    
    return {
      type: declaredType,
      confidence: Math.round(baseConfidence * 100) / 100,
    };
  }

  /**
   * Extract fields from document
   * Mock implementation
   */
  private async extractFields(
    _documentId: string,
    _documentType: DocumentType
  ): Promise<ExtractedField[]> {
    // Simulate processing time
    await this.delay(600);

    // Mock extracted fields
    // In production, this would parse OCR output
    const mockFields: ExtractedField[] = [
      {
        name: 'document_number',
        label: 'Document Number',
        value: 'XXXX XXXX XXXX',
        confidence: 0.95,
      },
      {
        name: 'issue_date',
        label: 'Issue Date',
        value: '2024-01-15',
        confidence: 0.88,
      },
    ];

    return mockFields;
  }

  /**
   * Simulate async delay
   */
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

/** Singleton instance */
export const documentProcessor = new DocumentProcessor();
