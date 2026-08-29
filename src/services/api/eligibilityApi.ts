/**
 * Eligibility API — Phase 17 Real End-to-End Integration
 * 
 * Connects mobile eligibility evaluation to backend:
 * - POST /api/v1/eligibility/reevaluate - Re-evaluate after document confirmation
 * - POST /api/v1/eligibility/bulk - Bulk eligibility evaluation
 */

import { apiClient, type ApiResponse } from './apiClient';
import type { EligibilityResult, RankedScheme } from '../../types';

// ─── Types ─────────────────────────────────────────────────────────────────

export interface EligibilityChangeRequest {
  documentId: string;
  confirmedFields: Record<string, unknown>;
  schemeId?: string;
}

export interface EligibilityChangeResponse {
  previousEligibility: {
    status: string;
    matchedCount: number;
    totalCriteria: number;
    [key: string]: unknown;
  };
  newEligibility: {
    status: string;
    matchedCount: number;
    totalCriteria: number;
    [key: string]: unknown;
  };
  eligibilityChanges: {
    newlySatisfied: string[];
    newlyUnsatisfied: string[];
    newlyEligible: string[];
    newlyIneligible: string[];
    statusChanged: boolean;
  };
  nextRecommendedAction?: {
    type: string;
    label: string;
    description: string;
  };
}

export interface BulkEligibilityRequest {
  schemeIds: string[];
  userContext?: {
    location?: string;
    educationLevel?: string;
    occupation?: string;
    hasDocuments?: string[];
  };
}

export interface BulkEligibilityResponse {
  results: EligibilityResult[];
  count: number;
  evaluatedAt: string;
}

export interface EligibilitySummary {
  schemeId: string;
  schemeName: string;
  status: 'eligible' | 'likely_eligible' | 'not_eligible' | 'incomplete' | 'unknown';
  matchedCount: number;
  totalCriteria: number;
  changes?: {
    newlySatisfied: string[];
    newlyUnsatisfied: string[];
    newlyEligible: string[];
    newlyIneligible: string[];
  };
}

// ─── Eligibility API ─────────────────────────────────────────────────────────────

class EligibilityApi {
  /**
   * Re-evaluate eligibility after document confirmation
   * Returns before/after comparison for "What Changed?" display
   */
  async reevaluate(
    request: EligibilityChangeRequest
  ): Promise<ApiResponse<EligibilityChangeResponse>> {
    return apiClient.post<EligibilityChangeResponse>('/api/v1/eligibility/reevaluate', {
      body: request,
    });
  }

  /**
   * Get bulk eligibility for multiple schemes
   */
  async bulkEvaluate(
    request: BulkEligibilityRequest
  ): Promise<ApiResponse<BulkEligibilityResponse>> {
    return apiClient.post<BulkEligibilityResponse>('/api/v1/eligibility/bulk', {
      body: request,
    });
  }

  /**
   * Evaluate eligibility for a single scheme
   */
  async evaluate(
    schemeId: string,
    userContext?: BulkEligibilityRequest['userContext']
  ): Promise<ApiResponse<EligibilityResult>> {
    return apiClient.get<EligibilityResult>(`/api/v1/schemes/${schemeId}/eligibility`);
  }

  /**
   * Get eligibility changes summary
   */
  getEligibilitySummary(
    previous: EligibilityChangeResponse['previousEligibility'],
    current: EligibilityChangeResponse['newEligibility'],
    changes: EligibilityChangeResponse['eligibilityChanges']
  ): EligibilitySummary {
    return {
      schemeId: 'all',
      schemeName: 'All Schemes',
      status: current.status as EligibilitySummary['status'],
      matchedCount: current.matchedCount,
      totalCriteria: current.totalCriteria,
      changes: {
        newlySatisfied: changes.newlySatisfied,
        newlyUnsatisfied: changes.newlyUnsatisfied,
        newlyEligible: changes.newlyEligible,
        newlyIneligible: changes.newlyIneligible,
      },
    };
  }

  /**
   * Check if backend is available
   */
  async healthCheck(): Promise<boolean> {
    try {
      const response = await apiClient.get<{ status: string }>('/api/v1/health');
      return response.success;
    } catch {
      return false;
    }
  }
}

// ─── Singleton ────────────────────────────────────────────────────────────────

export const eligibilityApi = new EligibilityApi();

export default eligibilityApi;
