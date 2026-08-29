export { IKnowledgeStore } from './interfaces';
export { InMemoryKnowledgeStore } from './InMemoryKnowledgeStore';

// Phase 7: Trust and verification
export { TrustedSourceRegistry, trustedSourceRegistry } from './TrustedSourceRegistry';
export type { SourceType, TrustLevel, VerificationStatus, TrustedDomain, SourceValidationResult } from './TrustedSourceRegistry';

// Phase 7: Freshness
export { KnowledgeFreshnessService, knowledgeFreshnessService } from './KnowledgeFreshnessService';
export type { FreshnessLevel, FreshnessResult } from './KnowledgeFreshnessService';

// Phase 7: Source fetching
export { SourceFetcher, sourceFetcher } from './SourceFetcher';
export type { FetchResult, FetchOptions } from './SourceFetcher';

// Phase 7: Conflict resolution
export { KnowledgeConflictResolver, knowledgeConflictResolver } from './KnowledgeConflictResolver';
export type { ConflictResult, ConflictingFact, ExtractedFact } from './KnowledgeConflictResolver';

// Phase 7: Hybrid retrieval
export { HybridRetriever, createHybridRetriever } from './HybridRetriever';
export type { RetrievalResult, HybridRetrievalOptions } from './HybridRetriever';

// Phase 12: PDF extraction
export { createPdfExtractor, createOcrProvider, pdfExtractor } from './PdfKnowledgeExtractor';
export type { IPdfKnowledgeExtractor, PdfExtractionResult, PdfChunk, PdfExtractionOptions } from './PdfKnowledgeExtractor';
export type { IOcrProvider } from './PdfKnowledgeExtractor';
export { MockOcrProvider, StandardPdfExtractor } from './PdfKnowledgeExtractor';

// Phase 12: Chunking
export { TextChunker, SemanticChunker, createChunker } from './Chunker';
export type { IChunker, ChunkOptions } from './Chunker';

// Phase 12: Knowledge ingestion
export { KnowledgeIngestionService, createKnowledgeIngestionService } from './KnowledgeIngestionService';
export type { IngestionMetadata, IngestionResult, IngestionOptions, ContentTypeDetector } from './KnowledgeIngestionService';
