import { v4 as uuidv4 } from 'uuid';
import { 
  KnowledgeDocument, 
  KnowledgeChunk, 
  KnowledgeEmbedding, 
  KnowledgeCategory, 
  LanguageCode,
  SourceMetadata
} from '../../types';
import { 
  IKnowledgeStore, 
  TrustStatistics, 
  FreshnessStatistics, 
  KnowledgeHealth 
} from './interfaces';
import { knowledgeFreshnessService } from './KnowledgeFreshnessService';

interface StoredDocument extends KnowledgeDocument {
  chunks: KnowledgeChunk[];
  embeddings: KnowledgeEmbedding[];
}

export class InMemoryKnowledgeStore implements IKnowledgeStore {
  private documents: Map<string, StoredDocument> = new Map();
  private chunks: Map<string, KnowledgeChunk> = new Map();
  private embeddings: Map<string, KnowledgeEmbedding> = new Map();
  private documentIndex: Map<string, string[]> = new Map(); // category -> documentIds

  async initialize(): Promise<void> {
    // No initialization needed for in-memory store
    console.log('📦 InMemoryKnowledgeStore initialized');
  }

  async addDocument(doc: KnowledgeDocument): Promise<string> {
    const storedDoc: StoredDocument = {
      ...doc,
      chunks: [],
      embeddings: [],
    };
    this.documents.set(doc.id, storedDoc);
    
    // Update category index
    const existing = this.documentIndex.get(doc.category) || [];
    if (!existing.includes(doc.id)) {
      existing.push(doc.id);
      this.documentIndex.set(doc.category, existing);
    }
    
    return doc.id;
  }

  async getDocument(id: string): Promise<KnowledgeDocument | null> {
    const doc = this.documents.get(id);
    if (!doc) return null;
    
    // Return document without internal chunks/embeddings
    const { chunks, embeddings, ...rest } = doc;
    return rest as KnowledgeDocument;
  }

  async updateDocument(id: string, updates: Partial<KnowledgeDocument>): Promise<boolean> {
    const doc = this.documents.get(id);
    if (!doc) return false;
    
    const updated = { ...doc, ...updates, updatedAt: new Date().toISOString() };
    this.documents.set(id, updated);
    return true;
  }

  async deleteDocument(id: string): Promise<boolean> {
    const doc = this.documents.get(id);
    if (!doc) return false;
    
    // Delete associated chunks and embeddings
    for (const chunk of doc.chunks) {
      this.chunks.delete(chunk.id);
      const emb = Array.from(this.embeddings.values()).find(e => e.chunkId === chunk.id);
      if (emb) this.embeddings.delete(emb.id);
    }
    
    this.documents.delete(id);
    
    // Update category index
    const existing = this.documentIndex.get(doc.category) || [];
    this.documentIndex.set(doc.category, existing.filter(dId => dId !== id));
    
    return true;
  }

  async listDocuments(options?: {
    category?: KnowledgeCategory;
    language?: LanguageCode;
    limit?: number;
    offset?: number;
    isDemo?: boolean;
    trustLevel?: string;
  }): Promise<KnowledgeDocument[]> {
    let docs = Array.from(this.documents.values());
    
    if (options?.category) {
      docs = docs.filter(d => d.category === options.category);
    }
    
    if (options?.language) {
      docs = docs.filter(d => 
        Array.isArray(d.language) 
          ? d.language.includes(options.language!)
          : d.language === options.language
      );
    }

    // Phase 7: Filter by isDemo
    if (options?.isDemo !== undefined) {
      docs = docs.filter(d => d.source.isDemo === options.isDemo);
    }

    // Phase 7: Filter by trust level
    if (options?.trustLevel) {
      docs = docs.filter(d => d.source.trustLevel === options.trustLevel);
    }
    
    // Sort by updatedAt descending
    docs.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    
    const offset = options?.offset || 0;
    const limit = options?.limit || docs.length;
    
    return docs.slice(offset, offset + limit).map(({ chunks, embeddings, ...rest }) => rest as KnowledgeDocument);
  }

  async addChunk(chunk: KnowledgeChunk): Promise<string> {
    this.chunks.set(chunk.id, chunk);
    
    // Update document's chunk list
    const doc = this.documents.get(chunk.documentId);
    if (doc && !doc.chunks.find(c => c.id === chunk.id)) {
      doc.chunks.push(chunk);
    }
    
    return chunk.id;
  }

  async getChunksForDocument(documentId: string): Promise<KnowledgeChunk[]> {
    const doc = this.documents.get(documentId);
    return doc?.chunks || [];
  }

  async addEmbedding(embedding: KnowledgeEmbedding): Promise<string> {
    this.embeddings.set(embedding.id, embedding);
    
    // Update document's embedding list
    const doc = this.documents.get(embedding.documentId);
    if (doc && !doc.embeddings.find(e => e.id === embedding.id)) {
      doc.embeddings.push(embedding);
    }
    
    return embedding.id;
  }

  async searchByEmbedding(queryEmbedding: number[], topK: number): Promise<Array<{
    chunkId: string;
    documentId: string;
    similarity: number;
  }>> {
    const results: Array<{ chunkId: string; documentId: string; similarity: number }> = [];
    
    for (const embedding of this.embeddings.values()) {
      const similarity = this.cosineSimilarity(queryEmbedding, embedding.embedding);
      results.push({
        chunkId: embedding.chunkId,
        documentId: embedding.documentId,
        similarity,
      });
    }
    
    // Sort by similarity descending and take top K
    results.sort((a, b) => b.similarity - a.similarity);
    return results.slice(0, topK);
  }

  async getDocumentCount(): Promise<number> {
    return this.documents.size;
  }

  async getChunkCount(): Promise<number> {
    return this.chunks.size;
  }

  async clear(): Promise<void> {
    this.documents.clear();
    this.chunks.clear();
    this.embeddings.clear();
    this.documentIndex.clear();
  }

  // Phase 7: Trust statistics
  async getTrustStatistics(): Promise<TrustStatistics> {
    const stats: TrustStatistics = {
      official: 0,
      verified: 0,
      community: 0,
      demo: 0,
    };

    for (const doc of this.documents.values()) {
      const level = doc.source.trustLevel;
      if (level in stats) {
        stats[level as keyof TrustStatistics]++;
      }
    }

    return stats;
  }

  // Phase 7: Freshness statistics
  async getFreshnessStatistics(): Promise<FreshnessStatistics> {
    const stats: FreshnessStatistics = {
      fresh: 0,
      aging: 0,
      stale: 0,
      expired: 0,
    };

    for (const doc of this.documents.values()) {
      const freshness = knowledgeFreshnessService.getFreshness({
        lastVerifiedAt: doc.source.lastUpdated,
        publishedAt: doc.source.effectiveDate,
        category: doc.category,
        isDemo: doc.source.isDemo,
      });
      stats[freshness.level]++;
    }

    return stats;
  }

  // Phase 7: Health check
  async getHealth(): Promise<KnowledgeHealth> {
    const trustStats = await this.getTrustStatistics();
    const freshnessStats = await this.getFreshnessStatistics();

    // Find last ingestion time
    let lastIngestion: string | undefined;
    let latestDate = new Date(0);

    for (const doc of this.documents.values()) {
      const docDate = new Date(doc.createdAt);
      if (docDate > latestDate) {
        latestDate = docDate;
        lastIngestion = doc.createdAt;
      }
    }

    return {
      totalDocuments: this.documents.size,
      totalChunks: this.chunks.size,
      trustStats,
      freshnessStats,
      conflicts: 0, // TODO: Implement conflict tracking
      lastIngestion,
    };
  }

  private cosineSimilarity(a: number[], b: number[]): number {
    if (a.length !== b.length) return 0;
    
    let dotProduct = 0;
    let normA = 0;
    let normB = 0;
    
    for (let i = 0; i < a.length; i++) {
      dotProduct += a[i] * b[i];
      normA += a[i] * a[i];
      normB += b[i] * b[i];
    }
    
    const denominator = Math.sqrt(normA) * Math.sqrt(normB);
    return denominator === 0 ? 0 : dotProduct / denominator;
  }
}
