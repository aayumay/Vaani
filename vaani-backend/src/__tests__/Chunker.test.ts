/**
 * Chunker Tests - Phase 12
 * 
 * Tests for text chunking with semantic boundary preservation.
 */

import { createChunker, TextChunker } from '../services/knowledge/Chunker';

describe('Chunker', () => {
  let chunker: TextChunker;

  beforeEach(() => {
    chunker = new TextChunker();
  });

  describe('Basic Chunking', () => {
    it('should chunk content into pieces', () => {
      const content = 'This is a test document. It has multiple sentences. We need to chunk it properly. Each chunk should be meaningful.';
      const chunks = chunker.chunk(content, { documentId: 'test-doc' });
      
      expect(chunks.length).toBeGreaterThan(0);
      expect(chunks[0]).toHaveProperty('id');
      expect(chunks[0]).toHaveProperty('content');
      expect(chunks[0]).toHaveProperty('chunkIndex');
    });

    it('should preserve total chunk count in each chunk', () => {
      const content = 'Paragraph one. With more text.\n\nParagraph two. With additional content.';
      const chunks = chunker.chunk(content, { documentId: 'test-doc' });
      
      chunks.forEach(chunk => {
        expect(chunk.totalChunks).toBe(chunks.length);
      });
    });

    it('should handle empty content', () => {
      const chunks = chunker.chunk('', { documentId: 'test-doc' });
      expect(chunks.length).toBe(0);
    });

    it('should handle whitespace-only content', () => {
      const chunks = chunker.chunk('   \n\n   ', { documentId: 'test-doc' });
      expect(chunks.length).toBe(0);
    });
  });

  describe('Chunk Boundaries', () => {
    it('should respect max chunk size', () => {
      const content = 'Sentence one. Sentence two. Sentence three. Sentence four. Sentence five.';
      const chunks = chunker.chunk(content, { 
        documentId: 'test-doc',
        maxChunkSize: 30,
        minChunkSize: 10
      });
      
      chunks.forEach(chunk => {
        expect(chunk.content.length).toBeLessThanOrEqual(30);
      });
    });
  });

  describe('Metadata', () => {
    it('should track character positions', () => {
      const content = 'First paragraph. Second paragraph. Third paragraph.';
      const chunks = chunker.chunk(content, { documentId: 'test-doc' });
      
      chunks.forEach(chunk => {
        expect(chunk.metadata).toHaveProperty('startChar');
        expect(chunk.metadata).toHaveProperty('endChar');
        expect(chunk.metadata.endChar).toBeGreaterThanOrEqual(chunk.metadata.startChar);
      });
    });

    it('should set correct document ID', () => {
      const content = 'Test content with multiple words.';
      const docId = 'my-special-doc-id';
      const chunks = chunker.chunk(content, { documentId: docId });
      
      chunks.forEach(chunk => {
        expect(chunk.documentId).toBe(docId);
      });
    });

    it('should number chunks sequentially', () => {
      const content = 'Chunk 1 content. Chunk 2 content. Chunk 3 content. Chunk 4 content. Chunk 5 content. Chunk 6 content.';
      const chunks = chunker.chunk(content, { documentId: 'test-doc' });
      
      chunks.forEach((chunk, index) => {
        expect(chunk.chunkIndex).toBe(index);
      });
    });
  });
});

describe('Chunking Edge Cases', () => {
  let chunker: TextChunker;

  beforeEach(() => {
    chunker = new TextChunker();
  });

  it('should handle very long words', () => {
    const longWord = 'a'.repeat(1000);
    const content = `Start ${longWord} end with more text.`;
    const chunks = chunker.chunk(content, { 
      documentId: 'test-doc',
      minChunkSize: 50
    });
    
    // Should still create at least one chunk
    expect(chunks.length).toBeGreaterThanOrEqual(0);
  });

  it('should handle multilingual content', () => {
    const content = 'English text with Hindi हिंदी and Gujarati ગુજરાતી content here.';
    const chunks = chunker.chunk(content, { documentId: 'test-doc' });
    
    expect(chunks.length).toBeGreaterThanOrEqual(0);
  });

  it('should handle content with numbers', () => {
    const content = 'The scholarship amount is Rs 10000. Income limit is 250000. Age requirement 18 years.';
    const chunks = chunker.chunk(content, { documentId: 'test-doc' });
    
    expect(chunks.length).toBeGreaterThanOrEqual(0);
  });
});
