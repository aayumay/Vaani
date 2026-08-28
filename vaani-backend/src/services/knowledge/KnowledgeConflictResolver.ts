/**
 * KnowledgeConflictResolver - Phase 7
 * 
 * Detects conflicting information across sources.
 * Important: Vaani must NOT silently choose one source.
 */

import { KnowledgeDocument, KnowledgeChunk } from '../../types';

export interface ConflictResult {
  conflictDetected: boolean;
  severity: 'high' | 'medium' | 'low';
  requiresReview: boolean;
  conflictingFacts: ConflictingFact[];
}

export interface ConflictingFact {
  field: string;
  values: Array<{
    value: string;
    sourceId: string;
    sourceTitle: string;
    publishedAt?: string;
    version?: string;
    trustLevel: string;
  }>;
  suggestedResolution?: 'newer_source' | 'official_source' | 'user_review';
  reason?: string;
}

export interface ExtractedFact {
  field: string;
  value: string;
  sourceId: string;
  sourceTitle: string;
  publishedAt?: string;
  version?: string;
  trustLevel: string;
}

/**
 * Known conflict patterns for government schemes
 */
const CONFLICT_PATTERNS = [
  {
    patterns: ['income', 'limit', 'threshold'],
    field: 'income_limit',
  },
  {
    patterns: ['age', 'minimum', 'eligibility'],
    field: 'age_limit',
  },
  {
    patterns: ['deadline', 'last date', 'apply by'],
    field: 'deadline',
  },
  {
    patterns: ['amount', 'scholarship', 'rupees', '₹'],
    field: 'scholarship_amount',
  },
  {
    patterns: ['document', 'required', 'needed'],
    field: 'required_documents',
  },
];

/**
 * KnowledgeConflictResolver
 */
export class KnowledgeConflictResolver {
  /**
   * Detect conflicts between documents
   */
  detectConflicts(
    documents: KnowledgeDocument[],
    chunks?: Map<string, KnowledgeChunk[]>
  ): ConflictResult[] {
    const conflicts: ConflictResult[] = [];

    // Extract facts from each document
    const factsByField = this.extractFacts(documents);

    // Check each field for conflicts
    for (const [field, facts] of Object.entries(factsByField)) {
      if (facts.length > 1) {
        // Check if values differ
        const uniqueValues = new Set(facts.map(f => this.normalizeValue(f.value)));
        
        if (uniqueValues.size > 1) {
          const conflict = this.createConflict(field, facts, documents);
          conflicts.push(conflict);
        }
      }
    }

    return conflicts;
  }

  /**
   * Extract structured facts from documents
   */
  private extractFacts(documents: KnowledgeDocument[]): Record<string, ExtractedFact[]> {
    const factsByField: Record<string, ExtractedFact[]> = {};

    for (const doc of documents) {
      // Check for known patterns
      for (const pattern of CONFLICT_PATTERNS) {
        const contentLower = doc.content.toLowerCase();
        
        for (const keyword of pattern.patterns) {
          if (contentLower.includes(keyword.toLowerCase())) {
            const value = this.extractValue(doc.content, keyword);
            if (value) {
              if (!factsByField[pattern.field]) {
                factsByField[pattern.field] = [];
              }
              factsByField[pattern.field].push({
                field: pattern.field,
                value,
                sourceId: doc.id,
                sourceTitle: doc.title,
                publishedAt: doc.source.lastUpdated,
                version: doc.version.toString(),
                trustLevel: doc.source.trustLevel,
              });
            }
          }
        }
      }
    }

    return factsByField;
  }

  /**
   * Extract value after a keyword
   */
  private extractValue(content: string, keyword: string): string | null {
    const lowerContent = content.toLowerCase();
    const keywordIndex = lowerContent.indexOf(keyword.toLowerCase());
    
    if (keywordIndex === -1) return null;

    // Find the end of the sentence
    const start = keywordIndex + keyword.length;
    const endPunctuation = content.indexOf('.', start);
    const endNewline = content.indexOf('\n', start);
    
    let end = content.length;
    if (endPunctuation !== -1) end = Math.min(end, endPunctuation);
    if (endNewline !== -1) end = Math.min(end, endNewline);

    const value = content.slice(start, end).trim();
    
    // Clean up the value
    return value
      .replace(/^[\s:—\-]+/, '') // Remove leading punctuation
      .replace(/[₹,]/g, '') // Remove currency symbols
      .trim()
      .substring(0, 200); // Limit length
  }

  /**
   * Normalize value for comparison
   */
  private normalizeValue(value: string): string {
    return value
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .replace(/[.,]/g, '')
      .trim();
  }

  /**
   * Create a conflict result
   */
  private createConflict(
    field: string,
    facts: ExtractedFact[],
    documents: KnowledgeDocument[]
  ): ConflictResult {
    // Determine severity based on trust levels
    const trustLevels = facts.map(f => f.trustLevel);
    const hasOfficial = trustLevels.includes('official');
    const hasVerified = trustLevels.includes('verified');

    let severity: 'high' | 'medium' | 'low' = 'medium';
    let requiresReview = true;
    let suggestedResolution: 'newer_source' | 'official_source' | 'user_review' = 'user_review';

    if (hasOfficial) {
      severity = 'medium';
      suggestedResolution = 'official_source';
    }

    // Check publication dates for precedence
    const withDates = facts.filter(f => f.publishedAt);
    if (withDates.length > 1) {
      const sorted = withDates.sort((a, b) => 
        new Date(b.publishedAt!).getTime() - new Date(a.publishedAt!).getTime()
      );
      
      if (sorted[0].trustLevel === sorted[1].trustLevel) {
        suggestedResolution = 'newer_source';
      }
    }

    return {
      conflictDetected: true,
      severity,
      requiresReview,
      conflictingFacts: [{
        field,
        values: facts.map(f => ({
          value: f.value,
          sourceId: f.sourceId,
          sourceTitle: f.sourceTitle,
          publishedAt: f.publishedAt,
          version: f.version,
          trustLevel: f.trustLevel,
        })),
        suggestedResolution,
        reason: this.getConflictReason(field, facts),
      }],
    };
  }

  /**
   * Get human-readable conflict reason
   */
  private getConflictReason(field: string, facts: ExtractedFact[]): string {
    const uniqueValues = [...new Set(facts.map(f => f.value))];
    
    switch (field) {
      case 'income_limit':
        return `Found ${uniqueValues.length} different income limit values in official documents`;
      case 'deadline':
        return `Found ${uniqueValues.length} different deadline dates`;
      case 'age_limit':
        return `Found ${uniqueValues.length} different age limit requirements`;
      case 'scholarship_amount':
        return `Found ${uniqueValues.length} different scholarship amounts`;
      case 'required_documents':
        return `Found different document requirements across sources`;
      default:
        return `Found conflicting information for ${field}`;
    }
  }

  /**
   * Check if facts are consistent
   */
  checkConsistency(facts: ExtractedFact[]): { consistent: boolean; conflicts: ConflictResult[] } {
    if (facts.length <= 1) {
      return { consistent: true, conflicts: [] };
    }

    const conflicts: ConflictResult[] = [];
    const fieldGroups: Record<string, ExtractedFact[]> = {};

    // Group by field
    for (const fact of facts) {
      if (!fieldGroups[fact.field]) {
        fieldGroups[fact.field] = [];
      }
      fieldGroups[fact.field].push(fact);
    }

    // Check each group
    for (const [field, fieldFacts] of Object.entries(fieldGroups)) {
      if (fieldFacts.length > 1) {
        const uniqueValues = new Set(fieldFacts.map(f => this.normalizeValue(f.value)));
        
        if (uniqueValues.size > 1) {
          const documents = fieldFacts.map(f => ({
            id: f.sourceId,
            title: f.sourceTitle,
            content: '',
            source: {
              publisher: f.sourceTitle,
              sourceType: 'government' as const,
              language: 'en' as const,
              retrievedAt: '',
              verificationStatus: 'verified' as const,
              trustLevel: f.trustLevel as any,
              isDemo: false,
            },
            category: 'general' as const,
            language: 'en',
            tags: [],
            createdAt: '',
            updatedAt: '',
            checksum: '',
            version: 1,
          }));
          
          conflicts.push(this.createConflict(field, fieldFacts, documents as any));
        }
      }
    }

    return {
      consistent: conflicts.length === 0,
      conflicts,
    };
  }
}

/**
 * Singleton instance
 */
export const knowledgeConflictResolver = new KnowledgeConflictResolver();
