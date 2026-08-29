/**
 * PDF Knowledge Extractor Tests - Phase 12
 * 
 * Tests for PDF text extraction and OCR abstraction.
 */

import { 
  createPdfExtractor, 
  createOcrProvider, 
  MockOcrProvider,
  StandardPdfExtractor 
} from '../services/knowledge/PdfKnowledgeExtractor';

describe('PdfKnowledgeExtractor', () => {
  let extractor: StandardPdfExtractor;

  beforeEach(() => {
    extractor = new StandardPdfExtractor();
  });

  describe('PDF Validation', () => {
    it('should reject non-PDF content', async () => {
      const buffer = Buffer.from('This is not a PDF file');
      const result = await extractor.extract(buffer);
      
      expect(result.success).toBe(false);
      expect(result.error).toContain('Invalid PDF');
    });

    it('should reject files that are too large', async () => {
      // Create a large buffer (over 10MB)
      const buffer = Buffer.alloc(11 * 1024 * 1024);
      buffer.write('%PDF-1.4'); // Fake header
      
      const result = await extractor.extract(buffer, { maxFileSize: 10 * 1024 * 1024 });
      
      expect(result.success).toBe(false);
      expect(result.error).toContain('too large');
    });

    it('should handle empty buffer', async () => {
      const buffer = Buffer.from('');
      const result = await extractor.extract(buffer);
      
      expect(result.success).toBe(false);
    });
  });

  describe('isScannedPdf Detection', () => {
    it('should detect potentially scanned PDFs', async () => {
      // A PDF with very little actual text content
      const buffer = Buffer.from('%PDF-1.4\n1 0 obj\n<<\n>>\nendobj\n');
      const isScanned = await extractor.isScannedPdf(buffer);
      
      // Should return boolean (true means likely scanned)
      expect(typeof isScanned).toBe('boolean');
    });
  });

  describe('Metadata Extraction', () => {
    it('should extract metadata without full content', async () => {
      const buffer = Buffer.from('%PDF-1.4\n1 0 obj\n<<\n/Creator (Test Creator)\n/Title (Test Document)\n/Count 5\n>>\nendobj\n');
      
      const metadata = await extractor.getMetadata(buffer);
      
      expect(metadata).toHaveProperty('isEncrypted');
      expect(metadata).toHaveProperty('isScanned');
    });

    it('should detect encrypted PDFs', async () => {
      const buffer = Buffer.from('%PDF-1.4\n/Encrypt\n');
      const metadata = await extractor.getMetadata(buffer);
      
      expect(metadata.isEncrypted).toBe(true);
    });
  });

  describe('Size Limits', () => {
    it('should enforce custom file size limits', async () => {
      const buffer = Buffer.alloc(100);
      buffer.write('%PDF-1.4');
      
      const result = await extractor.extract(buffer, { maxFileSize: 50 });
      
      expect(result.success).toBe(false);
    });

    it('should use default 10MB limit', async () => {
      const buffer = Buffer.alloc(11 * 1024 * 1024);
      buffer.write('%PDF-1.4');
      
      const result = await extractor.extract(buffer);
      
      expect(result.success).toBe(false);
      expect(result.error).toContain('too large');
    });
  });
});

describe('MockOcrProvider', () => {
  let ocrProvider: MockOcrProvider;

  beforeEach(() => {
    ocrProvider = createOcrProvider();
  });

  describe('Availability', () => {
    it('should report availability', () => {
      expect(typeof ocrProvider.isAvailable()).toBe('boolean');
    });
  });

  describe('Text Extraction', () => {
    it('should return failure for mock OCR', async () => {
      const buffer = Buffer.from('fake image data');
      const result = await ocrProvider.extractText(buffer);
      
      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });

    it('should indicate OCR is not available in development', async () => {
      const buffer = Buffer.from('fake image data');
      const result = await ocrProvider.extractText(buffer);
      
      expect(result.error).toContain('OCR not available');
    });
  });
});

describe('Content Type Detection', () => {
  let extractor: StandardPdfExtractor;

  beforeEach(() => {
    extractor = new StandardPdfExtractor();
  });

  it('should handle invalid content gracefully', async () => {
    const buffer = Buffer.from('');
    const result = await extractor.extract(buffer);
    
    // Should not throw, should return failure
    expect(result).toHaveProperty('success');
  });
});
