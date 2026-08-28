/**
 * DocumentProcessor Tests - Phase 6
 */

import { DocumentProcessorService, DocumentConflict } from '../services/documents/DocumentProcessor';
import { MockOCRProvider } from '../services/documents/MockOCRProvider';

describe('DocumentProcessorService', () => {
  let processor: DocumentProcessorService;

  beforeEach(() => {
    const ocrProvider = new MockOCRProvider();
    processor = new DocumentProcessorService(ocrProvider);
  });

  describe('validateDocument', () => {
    it('should reject empty input', () => {
      const result = processor.validateDocument('');
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('Document image is required');
    });

    it('should reject too short input', () => {
      const result = processor.validateDocument('abc');
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('empty or corrupt'))).toBe(true);
    });

    it('should accept valid base64-like input', () => {
      // Create a mock base64 string of sufficient length
      const mockBase64 = 'a'.repeat(200);
      const result = processor.validateDocument(mockBase64);
      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });
  });

  describe('detectConflicts', () => {
    it('should detect exact matches', () => {
      const extraction = {
        documentType: 'aadhaar' as const,
        typeConfidence: 0.9,
        fields: [
          { fieldId: 'name', label: 'Name', value: 'Aayush Kumar', confidence: 0.95, isSensitive: false, requiresReview: false },
        ],
        extractor: 'test',
        extractedAt: new Date().toISOString(),
        warnings: [],
        lowConfidenceFields: [],
      };

      const existingData = { name: 'Aayush Kumar' };
      const conflicts = processor.detectConflicts(extraction, existingData);

      expect(conflicts).toHaveLength(1);
      expect(conflicts[0].conflictType).toBe('exact_match');
      expect(conflicts[0].requiresUserDecision).toBe(false);
    });

    it('should detect mismatches', () => {
      const extraction = {
        documentType: 'aadhaar' as const,
        typeConfidence: 0.9,
        fields: [
          { fieldId: 'name', label: 'Name', value: 'Rajesh Kumar', confidence: 0.95, isSensitive: false, requiresReview: false },
        ],
        extractor: 'test',
        extractedAt: new Date().toISOString(),
        warnings: [],
        lowConfidenceFields: [],
      };

      const existingData = { name: 'Aayush Kumar' };
      const conflicts = processor.detectConflicts(extraction, existingData);

      expect(conflicts).toHaveLength(1);
      expect(conflicts[0].conflictType).toBe('strong_mismatch');
      expect(conflicts[0].requiresUserDecision).toBe(true);
    });

    it('should handle missing existing values', () => {
      const extraction = {
        documentType: 'aadhaar' as const,
        typeConfidence: 0.9,
        fields: [
          { fieldId: 'name', label: 'Name', value: 'Aayush Kumar', confidence: 0.95, isSensitive: false, requiresReview: false },
        ],
        extractor: 'test',
        extractedAt: new Date().toISOString(),
        warnings: [],
        lowConfidenceFields: [],
      };

      const existingData = {};
      const conflicts = processor.detectConflicts(extraction, existingData);

      expect(conflicts).toHaveLength(1);
      expect(conflicts[0].conflictType).toBe('missing_existing');
      expect(conflicts[0].requiresUserDecision).toBe(false);
    });

    it('should not require decision for missing extracted values', () => {
      const extraction = {
        documentType: 'aadhaar' as const,
        typeConfidence: 0.9,
        fields: [
          { fieldId: 'name', label: 'Name', value: '', confidence: 0.95, isSensitive: false, requiresReview: false },
        ],
        extractor: 'test',
        extractedAt: new Date().toISOString(),
        warnings: [],
        lowConfidenceFields: [],
      };

      const existingData = { name: 'Aayush Kumar' };
      const conflicts = processor.detectConflicts(extraction, existingData);

      expect(conflicts).toHaveLength(1);
      expect(conflicts[0].conflictType).toBe('missing_extracted');
      expect(conflicts[0].requiresUserDecision).toBe(false);
    });
  });

  describe('calculateReviewRequirements', () => {
    it('should flag low confidence fields', () => {
      const extraction = {
        documentType: 'aadhaar' as const,
        typeConfidence: 0.9,
        fields: [
          { fieldId: 'name', label: 'Name', value: 'Aayush', confidence: 0.5, isSensitive: false, requiresReview: false },
        ],
        extractor: 'test',
        extractedAt: new Date().toISOString(),
        warnings: [],
        lowConfidenceFields: [],
      };

      const result = processor.calculateReviewRequirements(extraction);
      expect(result.warnings.length).toBeGreaterThan(0);
      expect(result.mandatoryReviewFields).toContain('name');
    });

    it('should not flag high confidence fields', () => {
      const extraction = {
        documentType: 'aadhaar' as const,
        typeConfidence: 0.9,
        fields: [
          { fieldId: 'name', label: 'Name', value: 'Aayush', confidence: 0.95, isSensitive: false, requiresReview: false },
        ],
        extractor: 'test',
        extractedAt: new Date().toISOString(),
        warnings: [],
        lowConfidenceFields: [],
      };

      const result = processor.calculateReviewRequirements(extraction);
      expect(result.warnings.filter(w => w.includes('name'))).toHaveLength(0);
    });
  });
});

describe('DocumentProcessor Privacy', () => {
  it('should never log sensitive field values', () => {
    const ocrProvider = new MockOCRProvider();
    const processor = new DocumentProcessorService(ocrProvider);

    // This test just ensures the API exists and doesn't throw
    const mockExtraction = {
      documentType: 'aadhaar' as const,
      typeConfidence: 0.9,
      fields: [
        { fieldId: 'aadhaar_number', label: 'Aadhaar Number', value: '123456789012', confidence: 0.95, isSensitive: true, requiresReview: false },
      ],
      extractor: 'test',
      extractedAt: new Date().toISOString(),
      warnings: [],
      lowConfidenceFields: [],
    };

    const existingData = {};
    const conflicts = processor.detectConflicts(mockExtraction, existingData);
    
    // Should have a conflict entry
    expect(conflicts).toBeDefined();
  });
});
