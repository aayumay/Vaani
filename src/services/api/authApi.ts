/**
 * Authentication API — Phase 17 Real End-to-End Integration
 * 
 * Connects mobile authentication to backend:
 * - POST /api/v1/auth/login - Login
 * - POST /api/v1/auth/refresh - Refresh token
 * - POST /api/v1/auth/logout - Logout
 * - GET /api/v1/auth/me - Get current user
 */

import { apiClient } from './apiClient';

// ─── Types ─────────────────────────────────────────────────────────────────

export interface LoginRequest {
  identifier?: string;
  method?: 'phone' | 'email' | 'device';
}

export interface LoginResponse {
  success: boolean;
  user?: {
    userId: string;
    sessionId: string;
    isDevelopment: boolean;
  };
  tokens?: {
    accessToken: string;
    refreshToken: string;
    expiresIn: number;
    tokenType: string;
  };
  message: string;
  developmentNote?: string;
}

export interface RefreshResponse {
  success: boolean;
  tokens?: {
    accessToken: string;
    refreshToken: string;
    expiresIn: number;
    tokenType: string;
  };
  error?: string;
}

export interface MeResponse {
  success: boolean;
  user?: {
    userId: string;
    sessionId: string;
    authenticatedAt?: string;
    isDevelopment?: boolean;
  };
}

export interface VerifyResponse {
  valid: boolean;
  user?: {
    userId: string;
    sessionId: string;
  };
  error?: string;
}

// ─── Auth Store Interface ──────────────────────────────────────────────────────

export interface AuthStore {
  getAccessToken(): string | null;
  getRefreshToken(): string | null;
  getUserId(): string | null;
  isAuthenticated(): boolean;
  setTokens(accessToken: string, refreshToken: string): void;
  setUser(userId: string, sessionId?: string): void;
  clear(): void;
}

// Memory-based auth store (use expo-secure-store in production)
class MemoryAuthStore implements AuthStore {
  private accessToken: string | null = null;
  private refreshToken: string | null = null;
  private userId: string | null = null;
  private sessionId: string | null = null;

  getAccessToken(): string | null {
    return this.accessToken;
  }

  getRefreshToken(): string | null {
    return this.refreshToken;
  }

  getUserId(): string | null {
    return this.userId;
  }

  isAuthenticated(): boolean {
    return this.accessToken !== null && this.userId !== null;
  }

  setTokens(accessToken: string, refreshToken: string): void {
    this.accessToken = accessToken;
    this.refreshToken = refreshToken;
    apiClient.setAccessToken(accessToken);
    apiClient.setRefreshToken(refreshToken);
  }

  setUser(userId: string, sessionId?: string): void {
    this.userId = userId;
    this.sessionId = sessionId || null;
  }

  clear(): void {
    this.accessToken = null;
    this.refreshToken = null;
    this.userId = null;
    this.sessionId = null;
    apiClient.clearTokens();
  }
}

const authStore: AuthStore = new MemoryAuthStore();

// ─── Auth API ─────────────────────────────────────────────────────────────────

class AuthApi {
  /**
   * Login user
   */
  async login(request: LoginRequest = {}): Promise<LoginResponse> {
    try {
      const response = await apiClient.post<LoginResponse>('/api/v1/auth/login', {
        body: request,
        retry: 1,
      });

      if (response.success && response.data) {
        // Store tokens
        if (response.data.tokens) {
          authStore.setTokens(
            response.data.tokens.accessToken,
            response.data.tokens.refreshToken
          );
        }
        // Store user info
        if (response.data.user) {
          authStore.setUser(
            response.data.user.userId,
            response.data.user.sessionId
          );
        }
        return response.data;
      }

      return {
        success: false,
        message: response.error?.userMessage || 'Login failed',
      };
    } catch (error) {
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Login failed',
      };
    }
  }

  /**
   * Refresh access token
   */
  async refresh(): Promise<boolean> {
    const refreshToken = authStore.getRefreshToken();
    if (!refreshToken) {
      return false;
    }

    try {
      const response = await apiClient.post<RefreshResponse>('/api/v1/auth/refresh', {
        body: { refreshToken },
        retry: 0, // Don't retry refresh
      });

      if (response.success && response.data?.tokens) {
        authStore.setTokens(
          response.data.tokens.accessToken,
          response.data.tokens.refreshToken
        );
        return true;
      }

      // Refresh failed - clear tokens
      authStore.clear();
      return false;
    } catch {
      authStore.clear();
      return false;
    }
  }

  /**
   * Logout user
   */
  async logout(): Promise<void> {
    try {
      await apiClient.post('/api/v1/auth/logout');
    } catch {
      // Ignore logout errors - clear local state anyway
    }
    authStore.clear();
  }

  /**
   * Get current user info
   */
  async getMe(): Promise<MeResponse> {
    try {
      const response = await apiClient.get<MeResponse>('/api/v1/auth/me');
      return response.data || { success: false };
    } catch {
      return { success: false };
    }
  }

  /**
   * Verify token validity
   */
  async verify(token: string): Promise<VerifyResponse> {
    try {
      const response = await apiClient.post<VerifyResponse>('/api/v1/auth/verify', {
        body: { token },
        retry: 0,
      });
      return response.data || { valid: false };
    } catch {
      return { valid: false };
    }
  }

  /**
   * Check if user is authenticated
   */
  isAuthenticated(): boolean {
    return authStore.isAuthenticated();
  }

  /**
   * Get current user ID
   */
  getUserId(): string | null {
    return authStore.getUserId();
  }

  /**
   * Get access token
   */
  getAccessToken(): string | null {
    return authStore.getAccessToken();
  }

  /**
   * Clear authentication (local only)
   */
  clear(): void {
    authStore.clear();
  }
}

// ─── Singleton ────────────────────────────────────────────────────────────────

export const authApi = new AuthApi();

export default authApi;
