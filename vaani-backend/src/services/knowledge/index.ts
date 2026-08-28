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
