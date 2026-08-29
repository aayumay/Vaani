/**
 * User Context API — Phase 17 Real End-to-End Integration
 * 
 * Connects mobile user context to backend:
 * - GET /api/v1/context - Get user context
 * - PUT /api/v1/context - Update user context
 * - PATCH /api/v1/context/:field - Update specific field
 */

import { apiClient, type ApiResponse } from './apiClient';
import type { UserProfile } from '../../types';

// ─── Types ─────────────────────────────────────────────────────────────────

export interface UserContextResponse {
  userId: string;
  profile?: Partial<UserProfile>;
  lastUpdated: string;
  source: 'backend' | 'mock' | 'local';
  isDemo: boolean;
}

export interface UpdateContextRequest {
  field: string;
  value: unknown;
  source?: 'user' | 'document' | 'conversation';
  confidence?: number;
}

export interface UpdateContextResponse {
  success: boolean;
  field: string;
  previousValue?: unknown;
  newValue: unknown;
  source: string;
  message: string;
}

export interface SetContextFieldRequest {
  contextType: string;
  field: string;
  value: unknown;
  metadata?: {
    source?: string;
    sourceDocumentId?: string;
    confidence?: number;
    isVerified?: boolean;
  };
}

// ─── User Context API ─────────────────────────────────────────────────────────

class UserContextApi {
  /**
   * Get current user context
   */
  async getContext(userId?: string): Promise<ApiResponse<UserContextResponse>> {
    const params = userId ? `?userId=${encodeURIComponent(userId)}` : '';
    return apiClient.get<UserContextResponse>(`/api/v1/context${params}`);
  }

  /**
   * Get specific context field
   */
  async getField(
    field: string,
    userId?: string
  ): Promise<ApiResponse<{ field: string; value: unknown; source: string }>> {
    const params = userId ? `?userId=${encodeURIComponent(userId)}` : '';
    return apiClient.get<{ field: string; value: unknown; source: string }>(
      `/api/v1/context/${encodeURIComponent(field)}${params}`
    );
  }

  /**
   * Update user context (full profile)
   */
  async updateContext(
    profile: Partial<UserProfile>,
    userId?: string
  ): Promise<ApiResponse<{ success: boolean; updatedFields: string[]; message: string }>> {
    const params = userId ? `?userId=${encodeURIComponent(userId)}` : '';
    return apiClient.put<{ success: boolean; updatedFields: string[]; message: string }>(
      `/api/v1/context${params}`,
      { body: profile }
    );
  }

  /**
   * Update specific context field
   */
  async updateField(
    request: UpdateContextRequest,
    userId?: string
  ): Promise<ApiResponse<UpdateContextResponse>> {
    const params = userId ? `?userId=${encodeURIComponent(userId)}` : '';
    return apiClient.patch<UpdateContextResponse>(`/api/v1/context${params}`, {
      body: request,
    });
  }

  /**
   * Set context field with metadata (source tracking)
   */
  async setContextField(
    request: SetContextFieldRequest,
    userId?: string
  ): Promise<ApiResponse<{ success: boolean; field: string; message: string }>> {
    const params = userId ? `?userId=${encodeURIComponent(userId)}` : '';
    return apiClient.post<{ success: boolean; field: string; message: string }>(
      `/api/v1/context/set${params}`,
      { body: request }
    );
  }

  /**
   * Clear user context
   */
  async clearContext(
    userId?: string
  ): Promise<ApiResponse<{ success: boolean; message: string }>> {
    const params = userId ? `?userId=${encodeURIComponent(userId)}` : '';
    return apiClient.delete<{ success: boolean; message: string }>(
      `/api/v1/context${params}`
    );
  }

  /**
   * Check if backend supports user context
   */
  async healthCheck(): Promise<boolean> {
    try {
      const response = await apiClient.get<{ status: string }>('/api/v1/context/health');
      return response.success;
    } catch {
      return false;
    }
  }
}

// ─── Singleton ────────────────────────────────────────────────────────────────

export const userContextApi = new UserContextApi();

export default userContextApi;
