import { v4 as uuidv4 } from 'uuid';
import { 
  KnowledgeDocument, 
  KnowledgeChunk, 
  KnowledgeEmbedding, 
  SourceMetadata,
  KnowledgeIngestionRequest,
  KnowledgeIngestionResult,
  KnowledgeCategory,
  LanguageCode
} from '../../types';
import { IKnowledgeStore } from './interfaces';
import { createEmbedder, IEmbedder } from './Embedder';
import { chunkDocument, generateChecksum, extractKeywords } from './utils';

export class DocumentLoader {
  private store: IKnowledgeStore;
  private embedder: IEmbedder;

  constructor(store: IKnowledgeStore, embedder?: IEmbedder) {
    this.store = store;
    this.embedder = embedder || createEmbedder();
  }

  async ingestDocument(request: KnowledgeIngestionRequest): Promise<KnowledgeIngestionResult> {
    try {
      // 1. Validate input
      if (!request.title || !request.content || !request.source.publisher) {
        return {
          success: false,
          chunksCreated: 0,
          isDuplicate: false,
          message: 'Missing required fields: title, content, and source.publisher',
        };
      }

      // 2. Generate checksum for duplicate detection
      const contentChecksum = generateChecksum(request.content);
      
      // 3. Check for existing document with same checksum
      const existingDocs = await this.store.listDocuments({ limit: 100 });
      const duplicate = existingDocs.find(d => d.checksum === contentChecksum);
      
      if (duplicate) {
        return {
          success: true,
          documentId: duplicate.id,
          chunksCreated: 0,
          isDuplicate: true,
          message: 'Document already exists with identical content',
        };
      }

      // 4. Normalize content
      const normalizedContent = request.content
        .replace(/\r\n/g, '\n')
        .replace(/\t/g, ' ')
        .trim();

      // 5. Create source metadata
      const now = new Date().toISOString();
      const source: SourceMetadata = {
        url: request.source.url,
        publisher: request.source.publisher,
        sourceType: request.source.sourceType,
        authorityLevel: request.source.authorityLevel,
        language: request.source.language,
        region: request.source.region,
        retrievedAt: now,
        verificationStatus: request.source.sourceType === 'demo' ? 'demo' : 'pending',
        trustLevel: this.getTrustLevel(request.source.sourceType),
        isDemo: request.source.sourceType === 'demo',
      };

      // 6. Create document
      const documentId = uuidv4();
      const document: KnowledgeDocument = {
        id: documentId,
        title: request.title,
        content: normalizedContent,
        source,
        category: request.category,
        language: request.source.language,
        tags: request.tags || extractKeywords(normalizedContent),
        createdAt: now,
        updatedAt: now,
        checksum: contentChecksum,
        version: 1,
      };

      // 7. Store document
      await this.store.addDocument(document);

      // 8. Chunk content
      const chunks = chunkDocument(normalizedContent);
      
      // 9. Generate embeddings and store chunks
      const chunkTexts = chunks.map(c => c.content);
      const embeddings = await this.embedder.embedBatch(chunkTexts);
      
      let chunksCreated = 0;
      for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i];
        
        // Store chunk
        const chunkRecord: KnowledgeChunk = {
          id: uuidv4(),
          documentId,
          content: chunk.content,
          chunkIndex: chunk.chunkIndex,
          totalChunks: chunks.length,
          metadata: {
            startChar: chunk.startChar,
            endChar: chunk.endChar,
          },
        };
        await this.store.addChunk(chunkRecord);
        
        // Store embedding
        const embeddingRecord: KnowledgeEmbedding = {
          id: uuidv4(),
          chunkId: chunkRecord.id,
          documentId,
          embedding: embeddings[i],
          model: 'text-embedding-004',
          createdAt: now,
        };
        await this.store.addEmbedding(embeddingRecord);
        
        chunksCreated++;
      }

      return {
        success: true,
        documentId,
        chunksCreated,
        isDuplicate: false,
        message: `Document ingested successfully with ${chunksCreated} chunks`,
      };
    } catch (error) {
      console.error('Document ingestion error:', error);
      return {
        success: false,
        chunksCreated: 0,
        isDuplicate: false,
        message: `Ingestion failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  }

  private getTrustLevel(sourceType: string): 'official' | 'verified' | 'community' | 'demo' {
    switch (sourceType) {
      case 'government':
        return 'official';
      case 'educational':
      case 'institutional':
        return 'verified';
      case 'demo':
        return 'demo';
      default:
        return 'community';
    }
  }
}
