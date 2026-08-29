/**
 * API Client — Phase 14 Mobile ↔ Backend Integration
 * 
 * Centralized API client with:
 * - Authentication token management
 * - Request timeout
 * - Abort/cancellation
 * - Typed errors
 * - HTTP status handling
 * - Network failure detection
 * - Safe retry policy
 * - No sensitive logging
 */

import { API_BASE_URL, API_TIMEOUT_MS } from '../../config/env';
import type { VaaniError } from '../../types';

// ─── Token Storage Interface ───────────────────────────────────────────────────

interface TokenStore {
  getAccessToken(): string | null;
  setAccessToken(token: string | null): void;
  getRefreshToken(): string | null;
  setRefreshToken(token: string | null): void;
  clearTokens(): void;
}

// Memory-based token store (in production, use expo-secure-store)
class MemoryTokenStore implements TokenStore {
  private accessToken: string | null = null;
  private refreshToken: string | null = null;

  getAccessToken(): string | null {
    return this.accessToken;
  }

  setAccessToken(token: string | null): void {
    this.accessToken = token;
  }

  getRefreshToken(): string | null {
    return this.refreshToken;
  }

  setRefreshToken(token: string | null): void {
    this.refreshToken = token;
  }

  clearTokens(): void {
    this.accessToken = null;
    this.refreshToken = null;
  }
}

const tokenStore: TokenStore = new MemoryTokenStore();

// ─── API Error Types ───────────────────────────────────────────────────────────

export interface ApiError extends VaaniError {
  statusCode?: number;
  retryable: boolean;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: ApiError;
}

// ─── API Client Class ────────────────────────────────────────────────────────────

class ApiClient {
  private baseUrl: string;
  private defaultTimeout: number;

  constructor(baseUrl: string = API_BASE_URL, timeout: number = API_TIMEOUT_MS) {
    this.baseUrl = baseUrl;
    this.defaultTimeout = timeout;
  }

  /**
   * Set the access token for authenticated requests
   */
  setAccessToken(token: string | null): void {
    tokenStore.setAccessToken(token);
  }

  /**
   * Set the refresh token for token refresh
   */
  setRefreshToken(token: string | null): void {
    tokenStore.setRefreshToken(token);
  }

  /**
   * Clear all tokens (logout)
   */
  clearTokens(): void {
    tokenStore.clearTokens();
  }

  /**
   * Check if user is authenticated
   */
  isAuthenticated(): boolean {
    return tokenStore.getAccessToken() !== null;
  }

  /**
   * GET request
   */
  async get<T>(endpoint: string, options?: RequestOptions): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, { ...options, method: 'GET' });
  }

  /**
   * POST request
   */
  async post<T>(endpoint: string, options?: RequestOptions): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, { ...options, method: 'POST' });
  }

  /**
   * PUT request
   */
  async put<T>(endpoint: string, options?: RequestOptions): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, { ...options, method: 'PUT' });
  }

  /**
   * PATCH request
   */
  async patch<T>(endpoint: string, options?: RequestOptions): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, { ...options, method: 'PATCH' });
  }

  /**
   * DELETE request
   */
  async delete<T>(endpoint: string, options?: RequestOptions): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, { ...options, method: 'DELETE' });
  }

  /**
   * Core request method with authentication, timeout, and error handling
   */
  private async request<T>(
    endpoint: string,
    options: RequestOptions
  ): Promise<ApiResponse<T>> {
    const { method, body, headers, timeout = this.defaultTimeout, retry = 0 } = options;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeout);

    try {
      // Build headers
      const requestHeaders: Record<string, string> = {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...headers,
      };

      // Add auth token if available
      const accessToken = tokenStore.getAccessToken();
      if (accessToken) {
        requestHeaders['Authorization'] = `Bearer ${accessToken}`;
      }

      // Build URL
      const url = `${this.baseUrl}${endpoint}`;

      // Make request
      const response = await fetch(url, {
        method,
        headers: requestHeaders,
        body: body ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      // If the access token expired, attempt a refresh and retry the original
      // request exactly once. Without this, a successful refresh still leaves
      // the caller with an UNAUTHORIZED error and the user is logged out.
      if (response.status === 401 && !options._retriedAfterRefresh) {
        const refreshed = await this.tryRefreshToken();
        if (refreshed) {
          return this.request<T>(endpoint, {
            ...options,
            retry: (options.retry ?? 0) + 1,
            _retriedAfterRefresh: true,
          });
        }
      }

      // Handle response
      return this.handleResponse<T>(response);
    } catch (error) {
      clearTimeout(timeoutId);

      // Handle abort/timeout
      if (error instanceof Error && error.name === 'AbortError') {
        // Retry if allowed
        if (retry > 0) {
          return this.request<T>(endpoint, { ...options, retry: retry - 1 });
        }
        return {
          success: false,
          error: {
            code: 'NETWORK_ERROR',
            userMessage: "I'm having trouble connecting right now. Please check your connection.",
            technical: 'Request timed out',
            retryable: true,
          },
        };
      }

      // Handle network errors
      if (error instanceof TypeError && error.message.includes('Network')) {
        return {
          success: false,
          error: {
            code: 'NETWORK_OFFLINE',
            userMessage: "You're offline. Please check your connection.",
            technical: 'Network error',
            retryable: true,
          },
        };
      }

      // Generic error
      const apiError: ApiError = {
        code: 'NETWORK_ERROR',
        userMessage: "Something went wrong. Please try again.",
        technical: error instanceof Error ? error.message : 'Unknown error',
        retryable: false,
      };

      return { success: false, error: apiError };
    }
  }

  /**
   * Handle HTTP response with status code mapping
   */
  private async handleResponse<T>(response: Response): Promise<ApiResponse<T>> {
    const { status } = response;

    // Handle authentication errors (refresh already attempted in request())
    if (status === 401) {
      return {
        success: false,
        error: {
          code: 'UNAUTHORIZED',
          userMessage: 'Please log in to continue.',
          technical: 'Unauthorized',
          statusCode: 401,
          retryable: false,
        },
      };
    }

    // Handle forbidden
    if (status === 403) {
      return {
        success: false,
        error: {
          code: 'UNAUTHORIZED',
          userMessage: "You don't have permission for this action.",
          technical: 'Forbidden',
          statusCode: 403,
          retryable: false,
        },
      };
    }

    // Handle not found
    if (status === 404) {
      return {
        success: false,
        error: {
          code: 'NOT_FOUND',
          userMessage: 'The requested resource was not found.',
          technical: 'Not found',
          statusCode: 404,
          retryable: false,
        },
      };
    }

    // Handle validation errors
    if (status === 400) {
      let errorMessage = 'Invalid request. Please check your input.';
      try {
        const errorData = await response.json();
        if (errorData?.error) {
          errorMessage = errorData.error;
        }
      } catch {
        // Ignore JSON parse errors
      }
      return {
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          userMessage: errorMessage,
          technical: `HTTP 400: ${errorMessage}`,
          statusCode: 400,
          retryable: false,
        },
      };
    }

    // Handle rate limiting
    if (status === 429) {
      return {
        success: false,
        error: {
          code: 'RATE_LIMITED',
          userMessage: 'Too many requests. Please wait a moment.',
          technical: 'Rate limited',
          statusCode: 429,
          retryable: true,
        },
      };
    }

    // Handle server errors
    if (status >= 500) {
      return {
        success: false,
        error: {
          code: 'BACKEND_UNAVAILABLE',
          userMessage: 'The service is temporarily unavailable. Please try again.',
          technical: `HTTP ${status}`,
          statusCode: status,
          retryable: true,
        },
      };
    }

    // Handle success
    if (status >= 200 && status < 300) {
      // Handle empty responses
      const contentType = response.headers.get('content-type');
      if (contentType?.includes('application/json')) {
        try {
          const data = await response.json();
          return { success: true, data };
        } catch {
          // Empty or invalid JSON
          return { success: true, data: undefined as T };
        }
      }
      return { success: true, data: undefined as T };
    }

    // Unknown status
    return {
      success: false,
      error: {
        code: 'UNKNOWN',
        userMessage: 'Something unexpected happened.',
        technical: `Unexpected HTTP ${status}`,
        statusCode: status,
        retryable: false,
      },
    };
  }

  /**
   * Attempt to refresh the access token
   */
  private async tryRefreshToken(): Promise<boolean> {
    const refreshToken = tokenStore.getRefreshToken();
    if (!refreshToken) {
      return false;
    }

    try {
      const response = await fetch(`${this.baseUrl}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ refreshToken }),
      });

      if (response.ok) {
        const data = await response.json();
        // Backend refresh endpoint returns { success, tokens: { accessToken, refreshToken, ... } }
        const accessToken = data?.tokens?.accessToken ?? data?.accessToken;
        const newRefreshToken = data?.tokens?.refreshToken ?? data?.refreshToken;
        if (accessToken) {
          tokenStore.setAccessToken(accessToken);
          if (newRefreshToken) {
            tokenStore.setRefreshToken(newRefreshToken);
          }
          return true;
        }
      }
    } catch {
      // Refresh failed
    }

    // Clear tokens on refresh failure
    tokenStore.clearTokens();
    return false;
  }
}

// ─── Request Options ────────────────────────────────────────────────────────────

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  headers?: Record<string, string>;
  timeout?: number;
  retry?: number;
  _retriedAfterRefresh?: boolean;
}

// ─── Singleton Instance ────────────────────────────────────────────────────────

export const apiClient = new ApiClient();

export default apiClient;
