import { KnowledgeDocument, KnowledgeChunk, KnowledgeEmbedding, KnowledgeCategory, LanguageCode } from '../../types';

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
  clear(): Promise<void>;
}
