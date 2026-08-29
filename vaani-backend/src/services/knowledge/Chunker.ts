/**
 * Chunker - Phase 12
 * 
 * Chunks text content into manageable pieces for embedding and retrieval.
 * Preserves semantic boundaries (sentences, paragraphs).
 */

import { v4 as uuidv4 } from 'uuid';
import { KnowledgeChunk } from '../../types';

export interface ChunkOptions {
  documentId: string;
  maxChunkSize?: number;
  overlapSize?: number;
  minChunkSize?: number;
}

export interface IChunker {
  chunk(content: string, options: ChunkOptions): KnowledgeChunk[];
}

/**
 * Simple text chunker
 */
export class TextChunker implements IChunker {
  private defaultOptions = {
    maxChunkSize: 1000,
    overlapSize: 100,
    minChunkSize: 100,
  };

  chunk(content: string, options: ChunkOptions): KnowledgeChunk[] {
    const opts = { ...this.defaultOptions, ...options };
    const chunks: KnowledgeChunk[] = [];
    
    if (!content || content.trim().length === 0) {
      return chunks;
    }

    // Split by paragraphs first
    const paragraphs = content.split(/\n\s*\n/).filter(p => p.trim().length > 0);
    
    let currentChunk = '';
    let startChar = 0;
    let chunkIndex = 0;

    for (const paragraph of paragraphs) {
      // If adding this paragraph exceeds max size, save current and start new
      if (currentChunk.length + paragraph.length + 2 > opts.maxChunkSize) {
        if (currentChunk.length >= opts.minChunkSize!) {
          chunks.push(this.createChunk(
            opts.documentId,
            chunkIndex,
            currentChunk.trim(),
            startChar,
            startChar + currentChunk.length
          ));
          chunkIndex++;
          
          // Keep overlap
          const overlapStart = Math.max(0, currentChunk.length - opts.overlapSize!);
          startChar = startChar + overlapStart;
          currentChunk = currentChunk.slice(overlapStart);
        }
        
        // Start new chunk with current paragraph
        if (paragraph.length > opts.maxChunkSize) {
          // Split long paragraph into smaller pieces
          const subChunks = this.splitBySentences(paragraph, opts.maxChunkSize!, opts.minChunkSize!);
          for (const subChunk of subChunks) {
            if (currentChunk.length + subChunk.length + 2 > opts.maxChunkSize) {
              if (currentChunk.length >= opts.minChunkSize!) {
                chunks.push(this.createChunk(
                  opts.documentId,
                  chunkIndex,
                  currentChunk.trim(),
                  startChar,
                  startChar + currentChunk.length
                ));
                chunkIndex++;
                currentChunk = '';
                startChar = startChar + currentChunk.length;
              }
            }
            currentChunk += (currentChunk ? '\n\n' : '') + subChunk;
          }
        } else {
          currentChunk = paragraph;
        }
      } else {
        currentChunk += (currentChunk ? '\n\n' : '') + paragraph;
      }
    }

    // Add remaining content
    if (currentChunk.length >= opts.minChunkSize!) {
      chunks.push(this.createChunk(
        opts.documentId,
        chunkIndex,
        currentChunk.trim(),
        startChar,
        startChar + currentChunk.length
      ));
      chunkIndex++;
    }

    // Update total chunks for each chunk
    const totalChunks = chunks.length;
    return chunks.map(c => ({ ...c, totalChunks }));
  }

  private splitBySentences(text: string, maxSize: number, minSize: number): string[] {
    const sentences = text.split(/(?<=[.!?])\s+/);
    const chunks: string[] = [];
    let current = '';

    for (const sentence of sentences) {
      if (current.length + sentence.length + 1 > maxSize) {
        if (current.length >= minSize) {
          chunks.push(current);
          current = '';
        }
      }
      current += (current ? ' ' : '') + sentence;
    }

    if (current.length >= minSize) {
      chunks.push(current);
    }

    return chunks.length > 0 ? chunks : [text.slice(0, maxSize)];
  }

  private createChunk(
    documentId: string,
    index: number,
    content: string,
    startChar: number,
    endChar: number
  ): KnowledgeChunk {
    return {
      id: uuidv4(),
      documentId,
      content,
      chunkIndex: index,
      totalChunks: 0, // Will be updated later
      metadata: {
        startChar,
        endChar,
      },
    };
  }
}

/**
 * Semantic chunker - tries to maintain semantic coherence
 */
export class SemanticChunker implements IChunker {
  private textChunker = new TextChunker();

  chunk(content: string, options: ChunkOptions): KnowledgeChunk[] {
    // For now, delegate to text chunker
    // In production, could use more sophisticated NLP-based chunking
    return this.textChunker.chunk(content, options);
  }
}

/**
 * Factory function
 */
export function createChunker(): IChunker {
  return new TextChunker();
}
