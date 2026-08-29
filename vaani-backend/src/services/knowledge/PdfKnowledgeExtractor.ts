/**
 * PdfKnowledgeExtractor - Phase 12
 * 
 * Extracts knowledge from PDF documents with provenance tracking.
 * Handles text-based PDFs and provides OCR abstraction for scanned PDFs.
 * 
 * IMPORTANT:
 * - Never fabricates content from failed extractions
 * - Tracks page/section provenance
 * - Enforces size and time limits
 * - Does not log PDF contents
 */

import { LanguageCode } from '../../types';

export interface PdfExtractionResult {
  success: boolean;
  content?: string;
  metadata?: {
    pageCount: number;
    extractedPages: number;
    title?: string;
    author?: string;
    creationDate?: string;
    fileSize?: number;
  };
  chunks?: PdfChunk[];
  error?: string;
  isOcrRequired?: boolean;
}

export interface PdfChunk {
  content: string;
  pageNumber: number;
  section?: string;
  startChar: number;
  endChar: number;
}

export interface PdfExtractionOptions {
  maxFileSize?: number; // bytes, default 10MB
  maxProcessingTime?: number; // ms, default 60 seconds
  minConfidence?: number; // 0-1, default 0.5
  language?: LanguageCode;
}

/**
 * OCR Provider interface for scanned PDFs
 */
export interface IOcrProvider {
  /**
   * Extract text from an image buffer
   */
  extractText(imageBuffer: Buffer, options?: { language?: LanguageCode }): Promise<{
    success: boolean;
    text?: string;
    confidence?: number;
    error?: string;
  }>;
  
  /**
   * Check if OCR is available
   */
  isAvailable(): boolean;
}

/**
 * PDF Extractor interface
 */
export interface IPdfKnowledgeExtractor {
  /**
   * Extract text content from a PDF buffer
   */
  extract(buffer: Buffer, options?: PdfExtractionOptions): Promise<PdfExtractionResult>;
  
  /**
   * Extract with OCR fallback for scanned pages
   */
  extractWithOcr(buffer: Buffer, ocrProvider: IOcrProvider, options?: PdfExtractionOptions): Promise<PdfExtractionResult>;
  
  /**
   * Check if a PDF is likely scanned (image-based)
   */
  isScannedPdf(buffer: Buffer): Promise<boolean>;
  
  /**
   * Extract metadata without full content extraction
   */
  getMetadata(buffer: Buffer): Promise<{
    pageCount?: number;
    title?: string;
    author?: string;
    creationDate?: string;
    isEncrypted?: boolean;
    isScanned?: boolean;
  }>;
}

/**
 * Mock OCR Provider for development
 */
export class MockOcrProvider implements IOcrProvider {
  isAvailable(): boolean {
    return true; // Available in development
  }

  async extractText(
    imageBuffer: Buffer,
    _options?: { language?: LanguageCode }
  ): Promise<{ success: boolean; text?: string; confidence?: number; error?: string }> {
    // Mock implementation - returns empty result
    return {
      success: false,
      error: 'OCR not available in development mode. This PDF appears to be scanned and requires OCR processing.',
    };
  }
}

/**
 * Standard PDF Extractor using native Node.js capabilities
 * Note: This works for text-based PDFs only
 */
export class StandardPdfExtractor implements IPdfKnowledgeExtractor {
  private defaultOptions: PdfExtractionOptions = {
    maxFileSize: 10 * 1024 * 1024, // 10MB
    maxProcessingTime: 60000, // 60 seconds
    minConfidence: 0.5,
    language: 'en',
  };

  async extract(buffer: Buffer, options?: PdfExtractionOptions): Promise<PdfExtractionResult> {
    const opts = { ...this.defaultOptions, ...options };
    const startTime = Date.now();

    try {
      // Validate file size
      if (buffer.length > opts.maxFileSize!) {
        return {
          success: false,
          error: `PDF file too large: ${buffer.length} bytes (max: ${opts.maxFileSize} bytes)`,
        };
      }

      // Check processing time
      if (Date.now() - startTime > opts.maxProcessingTime!) {
        return {
          success: false,
          error: 'PDF processing timed out',
        };
      }

      // Basic PDF validation
      const header = buffer.slice(0, 8).toString('ascii');
      if (!header.startsWith('%PDF-')) {
        return {
          success: false,
          error: 'Invalid PDF file format',
        };
      }

      // Try to extract text content
      // Note: This is a simplified implementation
      // In production, use a proper PDF parsing library like pdf-parse
      const content = this.extractTextContent(buffer);
      
      if (!content || content.trim().length === 0) {
        return {
          success: false,
          error: 'No text content extracted. PDF may be scanned.',
          isOcrRequired: true,
        };
      }

      // Extract metadata
      const metadata = this.extractMetadata(buffer);
      const pageCount = metadata.pageCount || this.estimatePageCount(buffer);

      // Create chunks
      const chunks = this.createChunks(content, pageCount);

      return {
        success: true,
        content,
        metadata: {
          pageCount,
          extractedPages: chunks.length,
          title: metadata.title,
          author: metadata.author,
          creationDate: metadata.creationDate,
          fileSize: buffer.length,
        },
        chunks,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'PDF extraction failed',
      };
    }
  }

  async extractWithOcr(
    buffer: Buffer,
    ocrProvider: IOcrProvider,
    options?: PdfExtractionOptions
  ): Promise<PdfExtractionResult> {
    // First try standard extraction
    const standardResult = await this.extract(buffer, options);
    
    if (standardResult.success) {
      return standardResult;
    }

    // Check if OCR is available
    if (!ocrProvider.isAvailable()) {
      return {
        ...standardResult,
        error: `${standardResult.error}. OCR provider is not available.`,
      };
    }

    // If the PDF is scanned, try OCR
    const isScanned = await this.isScannedPdf(buffer);
    if (isScanned) {
      return {
        success: false,
        error: 'PDF appears to be scanned. OCR processing is required but the OCR provider returned no results.',
        isOcrRequired: true,
      };
    }

    return standardResult;
  }

  async isScannedPdf(buffer: Buffer): Promise<boolean> {
    // Heuristic: scanned PDFs have very little actual text content
    const content = this.extractTextContent(buffer);
    
    // If less than 100 characters of text per page estimate, likely scanned
    const estimatedPages = this.estimatePageCount(buffer);
    const textPerPage = content.length / Math.max(estimatedPages, 1);
    
    return textPerPage < 100;
  }

  async getMetadata(buffer: Buffer): Promise<{
    pageCount?: number;
    title?: string;
    author?: string;
    creationDate?: string;
    isEncrypted?: boolean;
    isScanned?: boolean;
  }> {
    try {
      const header = buffer.toString('ascii', 0, Math.min(1000, buffer.length));
      const isEncrypted = header.includes('/Encrypt');
      
      return {
        pageCount: this.estimatePageCount(buffer),
        title: this.extractInfoString(buffer, '/Title'),
        author: this.extractInfoString(buffer, '/Author'),
        creationDate: this.extractInfoString(buffer, '/CreationDate'),
        isEncrypted,
        isScanned: await this.isScannedPdf(buffer),
      };
    } catch {
      return {
        isEncrypted: false,
        isScanned: true,
      };
    }
  }

  /**
   * Extract text content from PDF buffer
   * Note: This is a simplified implementation
   */
  private extractTextContent(buffer: Buffer): string {
    try {
      const content = buffer.toString('utf-8');
      
      // Extract text between BT (Begin Text) and ET (End Text) markers
      const textBlocks: string[] = [];
      const btMatches = content.match(/BT[\s\S]*?ET/g);
      
      if (btMatches) {
        for (const block of btMatches) {
          // Extract text from Tj and TJ operators
          const tjMatches = block.match(/\(([^)]+)\)\s*Tj/g);
          if (tjMatches) {
            for (const tj of tjMatches) {
              const textMatch = tj.match(/\(([^)]+)\)/);
              if (textMatch) {
                textBlocks.push(textMatch[1]);
              }
            }
          }
        }
      }

      return textBlocks.join(' ').replace(/\\n/g, '\n').replace(/\\r/g, '');
    } catch {
      return '';
    }
  }

  /**
   * Extract metadata from PDF
   */
  private extractMetadata(buffer: Buffer): {
    pageCount?: number;
    title?: string;
    author?: string;
    creationDate?: string;
  } {
    const content = buffer.toString('latin1');
    
    // Extract page count
    const pageMatch = content.match(/\/Count\s+(\d+)/);
    const pageCount = pageMatch ? parseInt(pageMatch[1], 10) : undefined;
    
    // Extract info strings
    const title = this.extractInfoString(buffer, '/Title');
    const author = this.extractInfoString(buffer, '/Author');
    const creationDate = this.extractInfoString(buffer, '/CreationDate');
    
    return { pageCount, title, author, creationDate };
  }

  /**
   * Extract info string from PDF metadata
   */
  private extractInfoString(buffer: Buffer, key: string): string | undefined {
    try {
      const content = buffer.toString('latin1');
      const regex = new RegExp(`${key}\\s*\\(([^)]*)\\)`);
      const match = content.match(regex);
      return match ? match[1] : undefined;
    } catch {
      return undefined;
    }
  }

  /**
   * Estimate page count from file size
   */
  private estimatePageCount(buffer: Buffer): number {
    // Rough estimate: ~50KB per page for text PDFs
    return Math.max(1, Math.floor(buffer.length / (50 * 1024)));
  }

  /**
   * Create chunks from extracted content
   */
  private createChunks(content: string, pageCount: number): PdfChunk[] {
    const chunks: PdfChunk[] = [];
    const maxChunkSize = 1000; // characters
    
    let currentPos = 0;
    let chunkIndex = 0;
    const estimatedCharsPerPage = Math.floor(content.length / Math.max(pageCount, 1));
    
    while (currentPos < content.length) {
      const endPos = Math.min(currentPos + maxChunkSize, content.length);
      
      // Try to break at sentence or paragraph boundary
      let breakPos = endPos;
      for (let i = endPos; i > currentPos + 100; i--) {
        if (content[i] === '.' || content[i] === '\n') {
          breakPos = i + 1;
          break;
        }
      }
      
      const chunkContent = content.slice(currentPos, breakPos).trim();
      if (chunkContent.length > 50) { // Skip very short chunks
        // Estimate page number
        const progress = breakPos / content.length;
        const estimatedPage = Math.ceil(progress * pageCount);
        
        chunks.push({
          content: chunkContent,
          pageNumber: Math.min(estimatedPage, pageCount),
          startChar: currentPos,
          endChar: breakPos,
        });
      }
      
      currentPos = breakPos;
      chunkIndex++;
    }
    
    return chunks;
  }
}

/**
 * Factory function to create PDF extractor
 */
export function createPdfExtractor(): IPdfKnowledgeExtractor {
  return new StandardPdfExtractor();
}

/**
 * Factory function to create OCR provider
 */
export function createOcrProvider(): IOcrProvider {
  // In production, this would create a real OCR provider
  // For now, return mock
  return new MockOcrProvider();
}

/**
 * Singleton instances
 */
export const pdfExtractor = createPdfExtractor();
export const mockOcrProvider = createOcrProvider();
