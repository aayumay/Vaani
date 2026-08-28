import { KnowledgeDocument, KnowledgeChunk, KnowledgeEmbedding, KnowledgeCategory, LanguageCode } from '../../types';

// Phase 7: Extended interfaces with provenance and trust

export interface ChunkProvenance {
  documentId: string;
  sourceId: string;
  page?: number;
  section?: string;
  language: LanguageCode;
  chunkIndex: number;
}

export interface TrustStatistics {
  official: number;
  verified: number;
  community: number;
  demo: number;
}

export interface FreshnessStatistics {
  fresh: number;
  aging: number;
  stale: number;
  expired: number;
}

export interface KnowledgeHealth {
  totalDocuments: number;
  totalChunks: number;
  trustStats: TrustStatistics;
  freshnessStats: FreshnessStatistics;
  conflicts: number;
  lastIngestion?: string;
}

export interface IKnowledgeStore {
  initialize(): Promise<void>;
  
  // Document operations
  addDocument(doc: KnowledgeDocument): Promise<string>;
  getDocument(id: string): Promise<KnowledgeDocument | null>;
  updateDocument(id: string, updates: Partial<KnowledgeDocument>): Promise<boolean>;
  deleteDocument(id: string): Promise<boolean>;
  listDocuments(options?: {
    category?: KnowledgeCategory;
    language?: LanguageCode;
    limit?: number;
    offset?: number;
    isDemo?: boolean;
    trustLevel?: string;
  }): Promise<KnowledgeDocument[]>;
  
  // Chunk operations
  addChunk(chunk: KnowledgeChunk): Promise<string>;
  getChunksForDocument(documentId: string): Promise<KnowledgeChunk[]>;
  
  // Embedding operations
  addEmbedding(embedding: KnowledgeEmbedding): Promise<string>;
  searchByEmbedding(queryEmbedding: number[], topK: number): Promise<Array<{
    chunkId: string;
    documentId: string;
    similarity: number;
  }>>;
  
  // Utility
  getDocumentCount(): Promise<number>;
  getChunkCount(): Promise<number>;
  getTrustStatistics?(): Promise<TrustStatistics>;
  getFreshnessStatistics?(): Promise<FreshnessStatistics>;
  getHealth?(): Promise<KnowledgeHealth>;
  clear(): Promise<void>;
}
