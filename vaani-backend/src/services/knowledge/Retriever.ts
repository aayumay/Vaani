import { v4 as uuidv4 } from 'uuid';
import { KnowledgeDocument, KnowledgeChunk, SourceCard, LanguageCode } from '../../types';
import { IKnowledgeStore } from './interfaces';
import { createEmbedder, IEmbedder } from './Embedder';
import { chunkDocument, generateChecksum, extractKeywords, normalizeText } from './utils';

export class Retriever {
  private store: IKnowledgeStore;
  private embedder: IEmbedder;
  private similarityThreshold: number;

  constructor(store: IKnowledgeStore, embedder?: IEmbedder) {
    this.store = store;
    this.embedder = embedder || createEmbedder();
    this.similarityThreshold = 0.5;
  }

  async retrieve(
    query: string,
    topK: number = 5,
    language?: LanguageCode
  ): Promise<Array<{ chunk: KnowledgeChunk; document: KnowledgeDocument; similarity: number }>> {
    try {
      // Generate query embedding
      const queryEmbedding = await this.embedder.embed(query);
      
      // Search by embedding
      const searchResults = await this.store.searchByEmbedding(queryEmbedding, topK * 2);
      
      const results: Array<{ chunk: KnowledgeChunk; document: KnowledgeDocument; similarity: number }> = [];
      const seenDocuments = new Set<string>();
      
      for (const result of searchResults) {
        if (results.length >= topK) break;
        
        if (result.similarity < this.similarityThreshold) continue;
        
        const chunk = await this.getChunkById(result.chunkId);
        const document = await this.store.getDocument(result.documentId);
        
        if (!chunk || !document) continue;
        
        // Filter by language if specified
        if (language) {
          const docLanguages = Array.isArray(document.language) ? document.language : [document.language];
          if (!docLanguages.includes(language) && document.source.language !== language) {
            continue;
          }
        }
        
        // De-duplicate by document
        if (seenDocuments.has(document.id)) continue;
        seenDocuments.add(document.id);
        
        results.push({ chunk, document, similarity: result.similarity });
      }
      
      return results;
    } catch (error) {
      console.error('Retrieval error:', error);
      return [];
    }
  }

  async retrieveByKeywords(
    keywords: string[],
    topK: number = 5
  ): Promise<KnowledgeDocument[]> {
    const documents = await this.store.listDocuments({ limit: 100 });
    
    const scored = documents.map(doc => {
      const docText = normalizeText(`${doc.title} ${doc.content}`);
      let score = 0;
      
      for (const keyword of keywords) {
        if (docText.includes(keyword.toLowerCase())) {
          score++;
        }
      }
      
      return { document: doc, score };
    });
    
    scored.sort((a, b) => b.score - a.score);
    
    return scored
      .filter(s => s.score > 0)
      .slice(0, topK)
      .map(s => s.document);
  }

  async getContextForLLM(
    query: string,
    language?: LanguageCode,
    maxChars: number = 4000
  ): Promise<{ context: string; sources: SourceCard[] }> {
    const results = await this.retrieve(query, 5, language);
    
    if (results.length === 0) {
      return { context: '', sources: [] };
    }
    
    const sourceMap = new Map<string, SourceCard>();
    let context = '';
    
    for (const result of results) {
      // Add chunk content
      if (context.length + result.chunk.content.length < maxChars) {
        context += `\n\n---\nSource: ${result.document.title}\n${result.chunk.content}`;
      }
      
      // Collect unique sources
      if (!sourceMap.has(result.document.id)) {
        sourceMap.set(result.document.id, {
          title: result.document.title,
          publisher: result.document.source.publisher,
          url: result.document.source.url,
          lastUpdated: result.document.source.lastUpdated,
          trustLevel: result.document.source.trustLevel,
          isDemo: result.document.source.isDemo,
        });
      }
    }
    
    return {
      context: context.trim() || '',
      sources: Array.from(sourceMap.values()),
    };
  }

  private async getChunkById(chunkId: string): Promise<KnowledgeChunk | null> {
    const docs = await this.store.listDocuments({ limit: 1000 });
    for (const doc of docs) {
      const chunks = await this.store.getChunksForDocument(doc.id);
      const chunk = chunks.find(c => c.id === chunkId);
      if (chunk) return chunk;
    }
    return null;
  }
}
