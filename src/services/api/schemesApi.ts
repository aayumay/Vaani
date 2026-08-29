/**
 * Schemes & Eligibility API — Phase 14 Mobile ↔ Backend Integration
 * 
 * Connects mobile to backend:
 * - GET /api/v1/schemes - List schemes
 * - GET /api/v1/schemes/:id/eligibility - Get eligibility
 * - GET /api/v1/schemes/recommended - Get personalized recommendations
 * - POST /api/v1/eligibility/reevaluate - Re-evaluate after document confirmation
 */

import { apiClient, type ApiResponse } from './apiClient';
import type { RankedScheme } from '../../types/eligibility';
import type { EligibilityResult } from '../../types';

// ─── Types ─────────────────────────────────────────────────────────────────

export interface SchemeListResponse {
  schemes: SchemeInfo[];
  count: number;
  total: number;
  page: number;
  pageSize: number;
}

export interface SchemeInfo {
  id: string;
  name: string;
  description: string;
  provider: string;
  category: string;
  trustLevel: 'official' | 'verified' | 'community' | 'demo';
  freshness: string;
  lastVerified?: string;
  isDemo: boolean;
  deadline?: string;
  eligibilitySummary: {
    status: string;
    matchedCount: number;
    totalCriteria: number;
    missingSummary: string;
  };
}

export interface EligibilityResponse {
  schemeId: string;
  schemeName: string;
  status: 'eligible' | 'likely_eligible' | 'not_eligible' | 'incomplete' | 'unknown';
  score: number;
  matchedCriteria: Array<{
    field: string;
    passed: boolean;
    description: string;
    actualValue?: unknown;
  }>;
  failedCriteria: Array<{
    field: string;
    passed: boolean;
    description: string;
    reason?: string;
  }>;
  missingInformation: Array<{
    field: string;
    description: string;
    priority: 'high' | 'medium' | 'low';
  }>;
  missingDocuments: Array<{
    document: {
      type: string;
      label: string;
      mandatory: boolean;
    };
    userHas: boolean;
    verified: boolean;
    status: string;
  }>;
  sourceTrust: string;
  freshnessStatus: string;
  evaluatedAt: string;
}

export interface RecommendedSchemesResponse {
  schemes: RankedScheme[];
  count: number;
  dataSource: 'backend' | 'mock';
  isDemo: boolean;
}

export interface EligibilityChangeRequest {
  documentId: string;
  confirmedFields: Record<string, unknown>;
  schemeId?: string;
}

export interface EligibilityChangeResponse {
  previousEligibility: EligibilityResponse;
  newEligibility: EligibilityResponse;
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

// ─── Schemes API ─────────────────────────────────────────────────────────────

class SchemesApi {
  /**
   * List all available schemes with optional filters
   */
  async listSchemes(options?: {
    category?: string;
    state?: string;
    page?: number;
    pageSize?: number;
  }): Promise<ApiResponse<SchemeListResponse>> {
    const params = new URLSearchParams();
    if (options?.category) params.set('category', options.category);
    if (options?.state) params.set('state', options.state);
    if (options?.page) params.set('page', options.page.toString());
    if (options?.pageSize) params.set('pageSize', options.pageSize.toString());

    const query = params.toString();
    const endpoint = `/api/v1/schemes${query ? `?${query}` : ''}`;

    return apiClient.get<SchemeListResponse>(endpoint);
  }

  /**
   * Get eligibility for a specific scheme
   */
  async getEligibility(schemeId: string): Promise<ApiResponse<EligibilityResponse>> {
    return apiClient.get<EligibilityResponse>(`/api/v1/schemes/${schemeId}/eligibility`);
  }

  /**
   * Get personalized scheme recommendations
   */
  async getRecommended(options?: {
    limit?: number;
    category?: string;
  }): Promise<ApiResponse<RecommendedSchemesResponse>> {
    const params = new URLSearchParams();
    if (options?.limit) params.set('limit', options.limit.toString());
    if (options?.category) params.set('category', options.category);

    const query = params.toString();
    const endpoint = `/api/v1/schemes/recommended${query ? `?${query}` : ''}`;

    return apiClient.get<RecommendedSchemesResponse>(endpoint);
  }

  /**
   * Re-evaluate eligibility after document confirmation
   * Returns before/after comparison for "What Changed?" display
   */
  async reevaluateEligibility(
    request: EligibilityChangeRequest
  ): Promise<ApiResponse<EligibilityChangeResponse>> {
    return apiClient.post<EligibilityChangeResponse>('/api/v1/eligibility/reevaluate', {
      body: request,
    });
  }

  /**
   * Get eligibility for multiple schemes
   */
  async getBulkEligibility(schemeIds: string[]): Promise<ApiResponse<{
    results: EligibilityResponse[];
    count: number;
  }>> {
    return apiClient.post<{
      results: EligibilityResponse[];
      count: number;
    }>('/api/v1/eligibility/bulk', {
      body: { schemeIds },
    });
  }

  /**
   * Search schemes by keyword
   */
  async searchSchemes(query: string, options?: {
    limit?: number;
  }): Promise<ApiResponse<{ schemes: SchemeInfo[]; count: number }>> {
    const params = new URLSearchParams({ q: query });
    if (options?.limit) params.set('limit', options.limit.toString());

    return apiClient.get<{ schemes: SchemeInfo[]; count: number }>(
      `/api/v1/schemes/search?${params.toString()}`
    );
  }

  /**
   * Get scheme details
   */
  async getSchemeDetails(schemeId: string): Promise<ApiResponse<{
    scheme: SchemeInfo;
    eligibility: EligibilityResponse;
    requiredDocuments: Array<{
      type: string;
      label: string;
      description: string;
      mandatory: boolean;
    }>;
    applicationSteps: string[];
    source: {
      name: string;
      url?: string;
      trustLevel: string;
    };
  }>> {
    return apiClient.get(`/api/v1/schemes/${schemeId}`);
  }
}

// ─── Singleton ────────────────────────────────────────────────────────────────

export const schemesApi = new SchemesApi();

export default schemesApi;
