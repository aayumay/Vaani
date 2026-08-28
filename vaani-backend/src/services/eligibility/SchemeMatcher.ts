import {
  Scheme,
  UserContext,
  EligibilityResult,
  RankedScheme,
  VaaniIntent,
  KnowledgeCategory,
} from '../../types';
import { EligibilityEngine } from './EligibilityEngine';
import { ISchemeStore } from '../schemes/SchemeStore';

export interface SchemeMatcherOptions {
  intent?: VaaniIntent;
  category?: KnowledgeCategory;
  region?: string;
  limit?: number;
  minScore?: number;
}

export class SchemeMatcher {
  private schemeStore: ISchemeStore;
  private eligibilityEngine: EligibilityEngine;

  constructor(schemeStore: ISchemeStore) {
    this.schemeStore = schemeStore;
    this.eligibilityEngine = new EligibilityEngine();
  }

  /**
   * Find and rank schemes for a user based on eligibility
   */
  async findMatchingSchemes(
    user: UserContext,
    options: SchemeMatcherOptions = {}
  ): Promise<RankedScheme[]> {
    const {
      intent,
      category,
      region,
      limit = 10,
      minScore = 0,
    } = options;

    // Determine search parameters from intent
    let searchCategory = category;
    if (!searchCategory && intent) {
      searchCategory = this.categoryFromIntent(intent);
    }

    // Fetch candidate schemes
    const candidates = await this.schemeStore.listSchemes({
      category: searchCategory,
      region: region || user.location?.state,
      status: 'active',
    });

    // Evaluate eligibility for each scheme
    const results: RankedScheme[] = [];
    
    for (const scheme of candidates) {
      const eligibilityResult = this.eligibilityEngine.evaluate(scheme, user);
      
      // Skip if below minimum score
      if (eligibilityResult.score < minScore && eligibilityResult.status !== 'eligible') {
        continue;
      }
      
      // Calculate rank factors
      const rankFactors = this.calculateRankFactors(scheme, eligibilityResult, user);
      
      results.push({
        scheme,
        eligibilityResult,
        rank: 0, // Will be set after sorting
        rankFactors,
      });
    }

    // Sort results
    results.sort((a, b) => {
      // Primary: eligibility status (eligible > likely > incomplete > unknown > not_eligible)
      const statusOrder = ['eligible', 'likely_eligible', 'incomplete', 'unknown', 'not_eligible'];
      const statusDiff = statusOrder.indexOf(a.eligibilityResult.status) - statusOrder.indexOf(b.eligibilityResult.status);
      if (statusDiff !== 0) return statusDiff;
      
      // Secondary: score
      if (a.eligibilityResult.score !== b.eligibilityResult.score) {
        return b.eligibilityResult.score - a.eligibilityResult.score;
      }
      
      // Tertiary: fewer missing items
      const missingDiff = a.rankFactors.missingCount - b.rankFactors.missingCount;
      if (missingDiff !== 0) return missingDiff;
      
      // Quaternary: source trust
      if (a.rankFactors.sourceTrust !== b.rankFactors.sourceTrust) {
        return b.rankFactors.sourceTrust - a.rankFactors.sourceTrust;
      }
      
      // Quinary: deadline proximity (closer = higher priority for active schemes)
      if (a.rankFactors.deadlineProximity !== undefined && b.rankFactors.deadlineProximity !== undefined) {
        return b.rankFactors.deadlineProximity - a.rankFactors.deadlineProximity;
      }
      
      return 0;
    });

    // Assign ranks
    results.forEach((result, index) => {
      result.rank = index + 1;
    });

    return results.slice(0, limit);
  }

  /**
   * Get eligibility result for a specific scheme
   */
  async evaluateScheme(schemeId: string, user: UserContext): Promise<EligibilityResult | null> {
    const scheme = await this.schemeStore.getScheme(schemeId);
    if (!scheme) return null;
    
    return this.eligibilityEngine.evaluate(scheme, user);
  }

  /**
   * Get eligibility results for multiple schemes
   */
  async evaluateSchemes(schemeIds: string[], user: UserContext): Promise<EligibilityResult[]> {
    const results: EligibilityResult[] = [];
    
    for (const schemeId of schemeIds) {
      const result = await this.evaluateScheme(schemeId, user);
      if (result) results.push(result);
    }
    
    return results;
  }

  /**
   * Calculate rank factors for transparent ranking
   */
  private calculateRankFactors(
    scheme: Scheme,
    result: EligibilityResult,
    user: UserContext
  ): RankedScheme['rankFactors'] {
    const matchedCount = result.matchedCriteria.length;
    const totalCriteria = matchedCount + result.failedCriteria.length;
    const missingCount = result.missingInformation.length + 
                         result.missingDocuments.filter(d => d.document.mandatory && !d.userHas).length;
    
    // Calculate deadline proximity (days until deadline)
    let deadlineProximity: number | undefined;
    if (scheme.deadline) {
      const deadlineDate = new Date(scheme.deadline);
      const now = new Date();
      const daysUntil = Math.floor((deadlineDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
      
      // Closer deadlines get higher scores (within 30 days)
      if (daysUntil >= 0 && daysUntil <= 30) {
        deadlineProximity = 1 - (daysUntil / 30);
      } else if (daysUntil > 30) {
        deadlineProximity = 0.5;
      }
    }
    
    // Source trust score
    const sourceTrustScores: Record<string, number> = {
      official: 1.0,
      verified: 0.8,
      community: 0.5,
      demo: 0.2,
    };
    const sourceTrust = sourceTrustScores[result.sourceTrust] || 0.5;
    
    // Freshness score
    const freshnessScores: Record<string, number> = {
      verified: 1.0,
      pending: 0.7,
      stale: 0.3,
      invalid: 0,
      demo: 0.5,
    };
    const freshnessScore = freshnessScores[result.freshnessStatus] || 0.5;
    
    return {
      eligibilityScore: result.score,
      matchedCriteriaCount: matchedCount,
      totalCriteriaCount: totalCriteria,
      missingCount,
      deadlineProximity,
      sourceTrust,
      freshnessScore,
    };
  }

  /**
   * Map intent to knowledge category
   */
  private categoryFromIntent(intent: VaaniIntent): KnowledgeCategory | undefined {
    const mapping: Record<VaaniIntent, KnowledgeCategory> = {
      scholarship_discovery: 'scholarship',
      education: 'education',
      agriculture: 'agriculture',
      healthcare: 'healthcare',
      government_service: 'welfare_scheme',
      document_help: 'public_service',
      application_help: 'public_service',
      general_question: 'general',
      greeting: 'general',
      unknown: 'general',
    };
    return mapping[intent];
  }
}
