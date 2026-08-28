/**
 * KnowledgeFreshnessService - Phase 7
 * 
 * Determines freshness of knowledge based on metadata.
 * Different categories have different freshness policies.
 */

import { VerificationStatus, KnowledgeCategory } from '../../types';

export type FreshnessLevel = 'fresh' | 'aging' | 'stale' | 'expired';

/**
 * Freshness policy for different categories
 */
interface FreshnessPolicy {
  /** Days until considered aging */
  agingThresholdDays: number;
  /** Days until considered stale */
  staleThresholdDays: number;
  /** Days until considered expired */
  expiredThresholdDays: number;
}

/**
 * Freshness result
 */
export interface FreshnessResult {
  level: FreshnessLevel;
  daysSinceVerified: number;
  daysUntilStale: number | null;
  daysUntilExpired: number | null;
  policy: FreshnessPolicy;
  reasons: string[];
}

/**
 * KnowledgeFreshnessService
 */
export class KnowledgeFreshnessService {
  private policies: Map<KnowledgeCategory, FreshnessPolicy>;
  private defaultPolicy: FreshnessPolicy;

  constructor() {
    this.defaultPolicy = {
      agingThresholdDays: 30,
      staleThresholdDays: 90,
      expiredThresholdDays: 365,
    };

    this.policies = new Map();
    this.initializePolicies();
  }

  /**
   * Initialize freshness policies for different categories
   */
  private initializePolicies(): void {
    // Deadlines are highly time-sensitive
    this.policies.set('scholarship', {
      agingThresholdDays: 7,      // 1 week
      staleThresholdDays: 30,    // 1 month
      expiredThresholdDays: 180,  // 6 months
    });

    // Welfare schemes - moderately sensitive
    this.policies.set('welfare_scheme', {
      agingThresholdDays: 14,      // 2 weeks
      staleThresholdDays: 60,    // 2 months
      expiredThresholdDays: 180,  // 6 months
    });

    // Education info - moderately sensitive
    this.policies.set('education', {
      agingThresholdDays: 30,      // 1 month
      staleThresholdDays: 90,    // 3 months
      expiredThresholdDays: 365,  // 1 year
    });

    // Agriculture - seasonal, more sensitive
    this.policies.set('agriculture', {
      agingThresholdDays: 14,      // 2 weeks
      staleThresholdDays: 60,    // 2 months
      expiredThresholdDays: 180,   // 6 months
    });

    // Healthcare - moderately sensitive
    this.policies.set('healthcare', {
      agingThresholdDays: 30,      // 1 month
      staleThresholdDays: 90,    // 3 months
      expiredThresholdDays: 180,   // 6 months
    });

    // Public services - moderately sensitive
    this.policies.set('public_service', {
      agingThresholdDays: 30,      // 1 month
      staleThresholdDays: 90,    // 3 months
      expiredThresholdDays: 365,  // 1 year
    });

    // General info - less sensitive
    this.policies.set('general', {
      agingThresholdDays: 60,      // 2 months
      staleThresholdDays: 180,    // 6 months
      expiredThresholdDays: 365,   // 1 year
    });
  }

  /**
   * Get freshness for a document
   */
  getFreshness(params: {
    lastVerifiedAt?: string;
    publishedAt?: string;
    effectiveFrom?: string;
    effectiveUntil?: string;
    category?: KnowledgeCategory;
    isDemo?: boolean;
  }): FreshnessResult {
    // Demo documents are always marked as demo
    if (params.isDemo) {
      return {
        level: 'fresh',
        daysSinceVerified: 0,
        daysUntilStale: null,
        daysUntilExpired: null,
        policy: this.defaultPolicy,
        reasons: ['Demo document - freshness not applicable'],
      };
    }

    const policy = this.getPolicy(params.category);
    const now = new Date();

    // Use last verified date, or published date, or effective date
    const sourceDate = params.lastVerifiedAt || params.publishedAt || params.effectiveFrom;
    
    if (!sourceDate) {
      return {
        level: 'stale',
        daysSinceVerified: Infinity,
        daysUntilStale: 0,
        daysUntilExpired: 0,
        policy,
        reasons: ['No verification date available'],
      };
    }

    const sourceTime = new Date(sourceDate).getTime();
    if (isNaN(sourceTime)) {
      return {
        level: 'stale',
        daysSinceVerified: Infinity,
        daysUntilStale: 0,
        daysUntilExpired: 0,
        policy,
        reasons: ['Invalid verification date format'],
      };
    }

    const daysSinceVerified = Math.floor((now.getTime() - sourceTime) / (1000 * 60 * 60 * 24));

    // Check effective until date
    if (params.effectiveUntil) {
      const effectiveUntil = new Date(params.effectiveUntil);
      if (effectiveUntil <= now) {
        return {
          level: 'expired',
          daysSinceVerified,
          daysUntilStale: null,
          daysUntilExpired: 0,
          policy,
          reasons: [`Document expired on ${params.effectiveUntil}`],
        };
      }

      const daysUntilExpiry = Math.floor((effectiveUntil.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
      if (daysUntilExpiry <= 30) {
        return {
          level: 'aging',
          daysSinceVerified,
          daysUntilStale: Math.max(0, policy.staleThresholdDays - daysSinceVerified),
          daysUntilExpired: daysUntilExpiry,
          policy,
          reasons: [`Document expires in ${daysUntilExpiry} days`],
        };
      }
    }

    // Determine freshness based on days since verification
    const reasons: string[] = [];

    if (daysSinceVerified <= policy.agingThresholdDays) {
      return {
        level: 'fresh',
        daysSinceVerified,
        daysUntilStale: policy.staleThresholdDays - daysSinceVerified,
        daysUntilExpired: policy.expiredThresholdDays - daysSinceVerified,
        policy,
        reasons: [`Verified ${daysSinceVerified} days ago`],
      };
    }

    if (daysSinceVerified <= policy.staleThresholdDays) {
      return {
        level: 'aging',
        daysSinceVerified,
        daysUntilStale: policy.staleThresholdDays - daysSinceVerified,
        daysUntilExpired: policy.expiredThresholdDays - daysSinceVerified,
        policy,
        reasons: [`Verified ${daysSinceVerified} days ago - approaching stale`],
      };
    }

    if (daysSinceVerified <= policy.expiredThresholdDays) {
      return {
        level: 'stale',
        daysSinceVerified,
        daysUntilStale: 0,
        daysUntilExpired: policy.expiredThresholdDays - daysSinceVerified,
        policy,
        reasons: [`Information is ${daysSinceVerified} days old - may be outdated`],
      };
    }

    return {
      level: 'expired',
      daysSinceVerified,
      daysUntilStale: null,
      daysUntilExpired: 0,
      policy,
      reasons: [`Information is ${daysSinceVerified} days old - likely outdated`],
    };
  }

  /**
   * Map freshness level to verification status
   */
  levelToStatus(level: FreshnessLevel): VerificationStatus {
    switch (level) {
      case 'fresh':
        return 'verified';
      case 'aging':
        return 'pending';
      case 'stale':
        return 'stale';
      case 'expired':
        return 'stale'; // Map expired to stale for VerificationStatus
    }
  }

  /**
   * Map verification status to freshness level
   */
  statusToLevel(status: VerificationStatus): FreshnessLevel {
    switch (status) {
      case 'verified':
        return 'fresh';
      case 'pending':
        return 'aging';
      case 'stale':
      case 'invalid':
        return 'stale';
      case 'demo':
        return 'fresh';
    }
  }

  /**
   * Get policy for a category
   */
  private getPolicy(category?: KnowledgeCategory): FreshnessPolicy {
    if (category) {
      return this.policies.get(category) || this.defaultPolicy;
    }
    return this.defaultPolicy;
  }

  /**
   * Get all policies
   */
  getPolicies(): Map<KnowledgeCategory, FreshnessPolicy> {
    return new Map(this.policies);
  }

  /**
   * Update policy for a category
   */
  updatePolicy(category: KnowledgeCategory, policy: FreshnessPolicy): void {
    this.policies.set(category, policy);
  }

  /**
   * Check if source requires re-verification
   */
  requiresVerification(freshness: FreshnessResult): boolean {
    return freshness.level === 'stale' || freshness.level === 'expired';
  }

  /**
   * Get days until re-verification is needed
   */
  daysUntilVerificationNeeded(freshness: FreshnessResult): number | null {
    if (freshness.level === 'stale' || freshness.level === 'expired') {
      return 0;
    }
    return freshness.daysUntilStale;
  }
}

/**
 * Singleton instance
 */
export const knowledgeFreshnessService = new KnowledgeFreshnessService();
