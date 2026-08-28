/**
 * HybridRetriever - Phase 7
 * 
 * Combines semantic + keyword + metadata filtering for better retrieval.
 * Transparent ranking strategy with documented factors.
 */

import { KnowledgeDocument, KnowledgeChunk, SourceCard, LanguageCode } from '../../types';
import { IKnowledgeStore } from './interfaces';
import { createEmbedder, IEmbedder } from './Embedder';
import { knowledgeFreshnessService, FreshnessLevel } from './KnowledgeFreshnessService';
import { normalizeText, extractKeywords } from './utils';

export interface RetrievalResult {
  chunk: KnowledgeChunk;
  document: KnowledgeDocument;
  score: number;
  scoreBreakdown: {
    semanticScore: number;
    keywordScore: number;
    trustScore: number;
    freshnessScore: number;
    languageScore: number;
  };
  reason: string;
}

export interface HybridRetrievalOptions {
  topK?: number;
  language?: LanguageCode;
  category?: string;
  minTrustLevel?: 'official' | 'verified' | 'community';
  maxFreshness?: FreshnessLevel;
}

/**
 * Ranking weights (configurable)
 */
const RANKING_WEIGHTS = {
  semantic: 0.4,
  keyword: 0.2,
  trust: 0.25,
  freshness: 0.1,
  language: 0.05,
};

/**
 * Trust score mapping
 */
const TRUST_SCORES: Record<string, number> = {
  official: 1.0,
  verified: 0.7,
  community: 0.3,
  demo: 0.1,
};

/**
 * Freshness score mapping
 */
const FRESHNESS_SCORES: Record<FreshnessLevel, number> = {
  fresh: 1.0,
  aging: 0.6,
  stale: 0.2,
  expired: 0.0,
};

/**
 * HybridRetriever
 */
export class HybridRetriever {
  private store: IKnowledgeStore;
  private embedder: IEmbedder;

  constructor(store: IKnowledgeStore, embedder?: IEmbedder) {
    this.store = store;
    this.embedder = embedder || createEmbedder();
  }

  /**
   * Hybrid retrieval combining semantic, keyword, and metadata filters
   */
  async retrieve(
    query: string,
    options: HybridRetrievalOptions = {}
  ): Promise<RetrievalResult[]> {
    const {
      topK = 10,
      language,
      category,
      minTrustLevel,
      maxFreshness,
    } = options;

    try {
      // 1. Generate query embedding
      const queryEmbedding = await this.embedder.embed(query);
      const keywords = extractKeywords(query);
      const normalizedQuery = normalizeText(query).toLowerCase();

      // 2. Get all documents (in production, this would be paginated)
      const documents = await this.store.listDocuments({ limit: 500 });
      
      // 3. Get chunks for each document
      const results: RetrievalResult[] = [];

      for (const doc of documents) {
        // Apply metadata filters first
        if (category && doc.category !== category) continue;
        if (language) {
          const docLanguages = Array.isArray(doc.language) ? doc.language : [doc.language];
          if (!docLanguages.includes(language)) continue;
        }

        // Check trust level filter
        if (minTrustLevel) {
          const trustOrder = ['official', 'verified', 'community', 'demo'];
          const docTrustLevel = doc.source.trustLevel;
          const docTrustIndex = trustOrder.indexOf(docTrustLevel);
          const minTrustIndex = trustOrder.indexOf(minTrustLevel);
          if (docTrustIndex > minTrustIndex) continue;
        }

        // Check freshness filter
        if (maxFreshness) {
          const freshness = knowledgeFreshnessService.getFreshness({
            lastVerifiedAt: doc.source.lastUpdated,
            publishedAt: doc.source.effectiveDate,
            category: doc.category,
            isDemo: doc.source.isDemo,
          });
          
          const freshnessOrder = ['fresh', 'aging', 'stale', 'expired'];
          if (freshnessOrder.indexOf(freshness.level) > freshnessOrder.indexOf(maxFreshness)) {
            continue;
          }
        }

        // Get chunks for this document
        const chunks = await this.store.getChunksForDocument(doc.id);

        // Search by embedding
        const searchResults = await this.store.searchByEmbedding(queryEmbedding, chunks.length * 2);

        // Score each chunk
        for (const searchResult of searchResults) {
          const chunk = chunks.find(c => c.id === searchResult.chunkId);
          if (!chunk) continue;

          // Calculate scores
          const scores = this.calculateScores(chunk, doc, {
            queryEmbedding,
            semanticSimilarity: searchResult.similarity,
            keywords,
            normalizedQuery,
          });

          // Apply weights
          const totalScore = this.applyWeights(scores);

          results.push({
            chunk,
            document: doc,
            score: totalScore,
            scoreBreakdown: scores,
            reason: this.getScoreReason(scores),
          });
        }
      }

      // Sort by score
      results.sort((a, b) => b.score - a.score);

      // Deduplicate by document (keep highest scoring chunk)
      const seenDocs = new Set<string>();
      const deduplicated: RetrievalResult[] = [];
      
      for (const result of results) {
        if (!seenDocs.has(result.document.id)) {
          seenDocs.add(result.document.id);
          deduplicated.push(result);
          if (deduplicated.length >= topK) break;
        }
      }

      return deduplicated;
    } catch (error) {
      console.error('Hybrid retrieval error:', error);
      return [];
    }
  }

  /**
   * Calculate individual scores for ranking
   */
  private calculateScores(
    chunk: KnowledgeChunk,
    document: KnowledgeDocument,
    params: {
      queryEmbedding: number[];
      semanticSimilarity: number;
      keywords: string[];
      normalizedQuery: string;
    }
  ): RetrievalResult['scoreBreakdown'] {
    // Semantic score (already calculated by embedding similarity)
    const semanticScore = params.semanticSimilarity;

    // Keyword score
    const keywordScore = this.calculateKeywordScore(chunk.content, params.normalizedQuery, params.keywords);

    // Trust score
    const trustScore = TRUST_SCORES[document.source.trustLevel] || 0.5;

    // Freshness score
    const freshness = knowledgeFreshnessService.getFreshness({
      lastVerifiedAt: document.source.lastUpdated,
      publishedAt: document.source.effectiveDate,
      category: document.category,
      isDemo: document.source.isDemo,
    });
    const freshnessScore = FRESHNESS_SCORES[freshness.level] || 0.5;

    // Language score (bonus for matching language)
    let languageScore = 1.0;
    // Language scoring is handled by filtering in production

    return {
      semanticScore,
      keywordScore,
      trustScore,
      freshnessScore,
      languageScore,
    };
  }

  /**
   * Calculate keyword relevance score
   */
  private calculateKeywordScore(
    content: string,
    query: string,
    keywords: string[]
  ): number {
    if (keywords.length === 0) return 0.5; // Neutral score if no keywords

    const normalizedContent = normalizeText(content).toLowerCase();
    const queryWords = query.split(/\s+/).filter(w => w.length > 2);
    
    let matches = 0;
    let totalWeight = 0;

    // Check query words
    for (const word of queryWords) {
      totalWeight += 1;
      if (normalizedContent.includes(word)) {
        matches += 1;
      }
    }

    // Check extracted keywords
    for (const keyword of keywords) {
      totalWeight += 0.5; // Keywords weighted less
      if (normalizedContent.includes(keyword.toLowerCase())) {
        matches += 0.5;
      }
    }

    return totalWeight > 0 ? matches / totalWeight : 0.5;
  }

  /**
   * Apply ranking weights to scores
   */
  private applyWeights(scores: RetrievalResult['scoreBreakdown']): number {
    return (
      scores.semanticScore * RANKING_WEIGHTS.semantic +
      scores.keywordScore * RANKING_WEIGHTS.keyword +
      scores.trustScore * RANKING_WEIGHTS.trust +
      scores.freshnessScore * RANKING_WEIGHTS.freshness +
      scores.languageScore * RANKING_WEIGHTS.language
    );
  }

  /**
   * Get human-readable reason for score
   */
  private getScoreReason(scores: RetrievalResult['scoreBreakdown']): string {
    const factors: string[] = [];

    if (scores.semanticScore > 0.8) {
      factors.push('high semantic relevance');
    } else if (scores.semanticScore < 0.5) {
      factors.push('low semantic relevance');
    }

    if (scores.trustScore === 1.0) {
      factors.push('from official source');
    } else if (scores.trustScore === 0.7) {
      factors.push('from verified source');
    }

    if (scores.freshnessScore === 1.0) {
      factors.push('recently verified');
    } else if (scores.freshnessScore < 0.5) {
      factors.push('may need verification');
    }

    return factors.length > 0 ? factors.join(', ') : 'relevance based on multiple factors';
  }

  /**
   * Get context for LLM with source cards
   */
  async getContextForLLM(
    query: string,
    options: HybridRetrievalOptions = {}
  ): Promise<{ context: string; sources: SourceCard[]; conflicts?: any[] }> {
    const results = await this.retrieve(query, options);

    if (results.length === 0) {
      return { context: '', sources: [] };
    }

    // Build context string
    const maxChars = 4000;
    let context = '';
    const sourceMap = new Map<string, SourceCard>();

    for (const result of results) {
      const chunkContent = `\n\n[Source: ${result.document.title}]\n${result.chunk.content}`;
      
      if (context.length + chunkContent.length < maxChars) {
        context += chunkContent;
      }

      // Add source card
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
}

/**
 * Factory function
 */
export function createHybridRetriever(store: IKnowledgeStore): HybridRetriever {
  return new HybridRetriever(store);
}
